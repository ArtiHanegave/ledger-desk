package in.tallydesk;

import static org.junit.jupiter.api.Assertions.*;

import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.server.ResponseStatusException;

@SpringBootTest(
    properties = "spring.datasource.url=jdbc:h2:mem:tests;MODE=MySQL;LOCK_TIMEOUT=15000")
class LedgerTest {
  @Autowired Ledger ledger;
  @Autowired JdbcTemplate db;

  @Test
  void rollbackAfterDebit() {
    var before = ledger.snapshot();
    assertThrows(
        ResponseStatusException.class,
        () -> ledger.submit("fail-1", new Payment(3, 4, 100, null, true)));
    assertEquals(before, ledger.snapshot());
    audit();
  }

  @Test
  void refundAndRetry() {
    var before = ledger.snapshot().wallets();
    var t = ledger.submit("pay-1", new Payment(3, 4, 222, null, false));
    var refund = new Payment(4, 3, 222, t.ref(), false);
    assertThrows(
        ResponseStatusException.class,
        () -> ledger.submit("wrong", new Payment(4, 3, 223, t.ref(), false)));
    var result = ledger.submit("refund-1", refund);
    assertEquals(result, ledger.submit("refund-1", refund));
    assertThrows(ResponseStatusException.class, () -> ledger.submit("refund-2", refund));
    assertEquals(before, ledger.snapshot().wallets());
    audit();
  }

  @Test
  void simultaneousRetries() throws Exception {
    var refs = ConcurrentHashMap.newKeySet();
    parallel(i -> refs.add(ledger.submit("same-key", new Payment(3, 4, 1, null, false)).ref()));
    assertEquals(1, refs.size());
    assertThrows(
        ResponseStatusException.class,
        () -> ledger.submit("same-key", new Payment(3, 4, 2, null, false)));
    audit();
  }

  @Test
  void cannotOverspend() throws Exception {
    var wins = new AtomicInteger();
    long balance = ledger.snapshot().wallets().getFirst().balance();
    parallel(
        i -> {
          try {
            ledger.submit("race-" + i, new Payment(1, 2, balance, null, false));
            wins.incrementAndGet();
          } catch (ResponseStatusException e) {
            assertEquals("Insufficient funds.", e.getReason());
          }
        });
    assertEquals(1, wins.get());
    assertEquals(0, ledger.snapshot().wallets().getFirst().balance());
    audit();
  }

  void parallel(java.util.function.IntConsumer operation) throws Exception {
    try (var pool = Executors.newFixedThreadPool(12)) {
      var start = new CountDownLatch(1);
      List<Future<?>> work = new ArrayList<>();
      for (int i = 0; i < 12; i++) {
        int n = i;
        work.add(
            pool.submit(
                () -> {
                  start.await();
                  operation.accept(n);
                  return null;
                }));
      }
      start.countDown();
      for (var f : work) f.get(20, TimeUnit.SECONDS);
    }
  }

  void audit() {
    assertEquals(
        0,
        db.queryForObject(
            "select count(*) from wallets w where balance<>opening+"
                + "coalesce((select sum(delta) from postings p where p.wallet=w.id),0)",
            Integer.class));
    assertTrue(
        db.queryForList(
                "select t.ref from transfers t left join postings p on t.ref=p.ref "
                    + "group by t.ref having count(delta)<>2 or sum(delta)<>0")
            .isEmpty());
  }

  @Test
  void statementDifferences() {
    var rows =
        Api.compare(ledger.transfers(), "reference,amount\nTX-8101,1280\nTX-8102,8.55\nEXT-1,20");
    assertEquals(
        Set.of("Ledger only", "Statement only", "Amount mismatch", "Matched"),
        new HashSet<>(rows.stream().map(Api.Comparison::result).toList()));
  }

  @Test
  void badStatement() {
    for (String csv : List.of("reference,amount\nABC,1\nABC,2", "reference,amount\nABC,1.333", ""))
      assertThrows(ResponseStatusException.class, () -> Api.compare(List.of(), csv));
  }
}
