package in.tallydesk;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.util.*;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class Api {
  private final Ledger ledger;

  private final JdbcTemplate db;
  private final ObjectMapper mapper;

  Api(Ledger ledger, JdbcTemplate db, ObjectMapper mapper) {
    this.db = db;
    this.mapper = mapper;
    this.ledger = ledger;
  }

  @GetMapping("/ledger")
  Snapshot snapshot() {
    return ledger.snapshot();
  }

  @PostMapping(value = "/transfers", consumes = "application/json")
  Transfer create(
      @RequestHeader("Idempotency-Key") String key,
      @RequestBody Payment payment,
      Authentication auth) {
    if (payment.reversal() != null
        && auth.getAuthorities().stream().noneMatch(a -> a.getAuthority().equals("ROLE_ADMIN")))
      throw new ResponseStatusException(
          HttpStatus.FORBIDDEN, "Only administrators can refund payments.");
    return ledger.submit(key, payment);
  }

  @ExceptionHandler(ResponseStatusException.class)
  ResponseEntity<?> reject(ResponseStatusException ex) {
    return ResponseEntity.status(ex.getStatusCode()).body(Map.of("message", ex.getReason()));
  }

  @ExceptionHandler(DuplicateKeyException.class)
  ResponseEntity<?> duplicate() {
    return ResponseEntity.status(409)
        .body(Map.of("message", "Conflicting request. Refresh the ledger."));
  }

  record Comparison(String ref, Long ledgerPaise, Long providerPaise, String result) {}

  record Statement(String csv, String title) {}

  record Run(String id, String title, String author, long created, int count, int differences) {}

  record Report(Run run, List<Comparison> rows) {}

  @PostMapping(value = "/reconcile", consumes = "application/json")
  @Transactional(rollbackFor = Exception.class)
  Report reconcile(@RequestBody Statement statement, Authentication auth)
      throws JsonProcessingException {
    var rows = compare(ledger.transfers(), statement.csv());
    var title = statement.title() == null ? "" : statement.title().strip();
    if (title.isEmpty() || title.length() > 80)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Enter a statement name (up to 80 characters).");
    int diff = (int) rows.stream().filter(x -> !x.result().equals("Matched")).count();
    Run run =
        new Run(
            UUID.randomUUID().toString(),
            title,
            auth.getName(),
            System.currentTimeMillis(),
            rows.size(),
            diff);
    db.update(
        "insert into comparisons values(?,?,?,?,?,?,?)",
        run.id(),
        title,
        run.author(),
        run.created(),
        rows.size(),
        diff,
        mapper.writeValueAsString(rows));
    return new Report(run, rows);
  }

  private Run readRun(java.sql.ResultSet r) throws java.sql.SQLException {
    return new Run(
        r.getString("run_id"),
        r.getString("title"),
        r.getString("author"),
        r.getLong("created"),
        r.getInt("row_count"),
        r.getInt("differences"));
  }

  @GetMapping("/history")
  List<Run> history() {
    return db.query(
        "select run_id,title,author,created,row_count,differences from comparisons order by created"
            + " desc",
        (r, i) -> readRun(r));
  }

  @GetMapping("/history/{id}")
  Report report(@PathVariable String id) throws JsonProcessingException {
    var result =
        db.query(
            "select * from comparisons where run_id=?",
            (r, i) -> Map.entry(readRun(r), r.getString("results")),
            id);
    if (result.isEmpty())
      throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Comparison not found.");
    var saved = result.getFirst();
    return new Report(
        saved.getKey(), Arrays.asList(mapper.readValue(saved.getValue(), Comparison[].class)));
  }

  // Strict two-column format. Refunds have their own reference and a positive amount.
  static List<Comparison> compare(List<Transfer> transfers, String csv) {
    if (csv == null || csv.length() > 500000 || !csv.strip().startsWith("reference,amount"))
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Expected reference,amount header.");
    String[] rows = csv.strip().split("\\R");
    if (!rows[0].equals("reference,amount") || rows.length < 2)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Provide a header and at least one payment.");
    Map<String, Long> external = new LinkedHashMap<>();
    for (int i = 1; i < rows.length; i++) {
      String line = rows[i].strip();
      if (!line.matches("[A-Z0-9-]{1,40},[0-9]{1,10}([.][0-9]{1,2})?"))
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST, "Invalid statement row " + (i + 1));
      String[] fields = line.split(",");
      long amount = new BigDecimal(fields[1]).movePointRight(2).longValueExact();
      if (amount == 0 || external.putIfAbsent(fields[0], amount) != null)
        throw new ResponseStatusException(
            HttpStatus.BAD_REQUEST, "Zero amount or duplicate at row " + (i + 1));
    }
    List<Comparison> out = new ArrayList<>();
    for (Transfer t : transfers) {
      Long actual = external.remove(t.ref());
      out.add(
          new Comparison(
              t.ref(),
              t.paise(),
              actual,
              actual == null
                  ? "Ledger only"
                  : actual == t.paise() ? "Matched" : "Amount mismatch"));
    }
    external.forEach((ref, amount) -> out.add(new Comparison(ref, null, amount, "Statement only")));
    return out;
  }
}
