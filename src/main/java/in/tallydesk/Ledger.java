package in.tallydesk;

import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

record Wallet(int id, String label, long balance) {}

record Payment(int sender, int recipient, long paise, String reversal, boolean simulateFailure) {}

record Transfer(
    String ref, String key, int sender, int recipient, long paise, String reversal, long created) {}

record Posting(String ref, int wallet, long delta) {}

record Snapshot(List<Wallet> wallets, List<Transfer> transfers, List<Posting> postings) {}

@Service
public class Ledger {
  private final JdbcTemplate db;

  Ledger(JdbcTemplate db) {
    this.db = db;
  }

  @Transactional
  public void seed() {
    if (db.queryForObject("select count(*) from wallets", Integer.class) > 0) return;
    String[] names = {"Asha Rao", "Kunal Shah", "Paper Street Books", "Mango Café"};
    for (int i = 0; i < names.length; i++)
      db.update("insert into wallets values(?,?,?,?)", i + 1, names[i], 2500000, 2500000);
    int[][] examples = {
      {1, 3, 128000}, {2, 4, 36500}, {2, 3, 84500}, {1, 4, 22000},
      {1, 3, 159900}, {2, 4, 48000}, {2, 3, 72500}, {1, 4, 31500}
    };
    long now = System.currentTimeMillis();
    for (int i = 0; i < examples.length; i++) {
      int[] p = examples[i];
      move(
          "TX-" + (8101 + i),
          "demo-" + i,
          new Payment(p[0], p[1], p[2], null, false),
          now - (long) new int[] {144, 120, 96, 72, 48, 24, 3, 0}[i] * 3600000L);
    }
  }

  @Transactional(
      readOnly = true,
      isolation = org.springframework.transaction.annotation.Isolation.REPEATABLE_READ)
  public Snapshot snapshot() {
    var wallets =
        db.query(
            "select * from wallets order by id",
            (r, i) -> new Wallet(r.getInt("id"), r.getString("label"), r.getLong("balance")));
    var postings =
        db.query(
            "select * from postings order by ref, delta",
            (r, i) -> new Posting(r.getString("ref"), r.getInt("wallet"), r.getLong("delta")));
    return new Snapshot(wallets, transfers(), postings);
  }

  List<Transfer> transfers() {
    return queryTransfers("order by created desc, ref");
  }

  private List<Transfer> queryTransfers(String clause, Object... args) {
    return db.query(
        "select * from transfers " + clause,
        (r, i) ->
            new Transfer(
                r.getString("ref"),
                r.getString("request_key"),
                r.getInt("sender"),
                r.getInt("recipient"),
                r.getLong("paise"),
                r.getString("reversal"),
                r.getLong("created")),
        args);
  }

  private ResponseStatusException conflict(String message) {
    return new ResponseStatusException(HttpStatus.CONFLICT, message);
  }

  @Transactional
  public Transfer submit(String key, Payment p) {
    if (!key.matches("[a-z0-9-]{5,70}")
        || p.sender() == p.recipient()
        || p.paise() < 1
        || p.paise() > 10000000)
      throw new ResponseStatusException(
          HttpStatus.BAD_REQUEST, "Check wallets, amount and request key.");

    // Always lock in ID order, including refunds. A retry must see the committed result.
    for (int id :
        new int[] {Math.min(p.sender(), p.recipient()), Math.max(p.sender(), p.recipient())})
      if (db.queryForList("select id from wallets where id=? for update", id).isEmpty())
        throw conflict("Unknown account.");

    var history =
        p.reversal() == null
            ? queryTransfers("where request_key=?", key)
            : queryTransfers(
                "where request_key=? or ref=? or reversal=?", key, p.reversal(), p.reversal());
    for (Transfer t : history) {
      if (t.key().equals(key)) {
        if (t.sender() == p.sender()
            && t.recipient() == p.recipient()
            && t.paise() == p.paise()
            && Objects.equals(t.reversal(), p.reversal())) return t;
        throw conflict("This request key already belongs to a different transfer.");
      }
    }
    if (p.reversal() != null) {
      Transfer original =
          history.stream()
              .filter(t -> t.ref().equals(p.reversal()))
              .findFirst()
              .orElseThrow(() -> conflict("Original payment not found."));
      if (original.reversal() != null
          || original.sender() != p.recipient()
          || original.recipient() != p.sender()
          || original.paise() != p.paise())
        throw conflict("Refund must exactly reverse the original payment.");
      if (history.stream().anyMatch(t -> original.ref().equals(t.reversal())))
        throw conflict("Already refunded.");
    }
    return move(
        "TX-" + UUID.randomUUID().toString().substring(0, 12).toUpperCase(Locale.ROOT),
        key,
        p,
        System.currentTimeMillis());
  }

  private Transfer move(String ref, String key, Payment p, long time) {
    db.update(
        "insert into transfers values(?,?,?,?,?,?,?)",
        ref,
        key,
        p.sender(),
        p.recipient(),
        p.paise(),
        p.reversal(),
        time);
    if (db.update(
            "update wallets set balance=balance-? where id=? and balance>=?",
            p.paise(),
            p.sender(),
            p.paise())
        != 1) throw conflict("Insufficient funds.");
    db.update("insert into postings values(?,?,?)", ref, p.sender(), -p.paise());
    if (p.simulateFailure())
      throw conflict("Simulated failure after debit. Both balances are unchanged.");
    db.update("update wallets set balance=balance+? where id=?", p.paise(), p.recipient());
    db.update("insert into postings values(?,?,?)", ref, p.recipient(), p.paise());
    return new Transfer(ref, key, p.sender(), p.recipient(), p.paise(), p.reversal(), time);
  }
}
