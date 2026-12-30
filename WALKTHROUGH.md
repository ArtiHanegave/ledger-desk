# How to investigate a transfer

Start with TX-8106. Its receipt shows a debit of 48,000 paise and a credit of 48,000 paise. The sample provider statement shows 49,000 paise. The internal books balance, yet the external record disagrees. These are two different checks.

## Questions to answer from the code

**Why store paise?** The UI converts the two decimal places to an integer before sending a request. The CSV parser uses BigDecimal, then converts exactly to paise. This avoids rounding surprises in the stored balances.

**What if two requests spend the last ₹100?** Ledger.submit locks both wallets in the same order for every transfer. One writer gets the locks first. Its debit succeeds only if there is sufficient balance. After it commits, the second writer sees the new balance. LedgerTest.cannotOverspend sends twelve competing requests.

**What if the server commits but the response is lost?** Send the same request key and same details. The stored reference is returned. The client must preserve the key. Starting a new form can create a second payment. Try changing the amount with the same key using the README example.

**Why keep both postings and balances?** Balances give a quick current value. Postings give a history. The audit test checks that each wallet equals opening balance plus signed postings and every transfer has two entries adding up to zero.

**What if a refund is requested twice?** The same key returns the existing refund. A different key for the same original is rejected. A unique constraint on reversal provides another safeguard.

**How does comparison work?** Index the CSV by reference. Walk the ledger and remove matches while comparing amounts. Leftover rows exist only in the statement. Expected runtime grows with the combined number of records.

## A useful first change to make yourself

Add a date range to the comparison and test what happens at midnight in India. Decide which clock the statement follows before writing the query. Keep an example where the ledger is correct but the settlement falls on the next day.
