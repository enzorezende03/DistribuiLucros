# Architecture rules

- After saving a company's initial Ata balance, call the admin-only reconciliation RPC before invalidating cached balances; existing approved distributions must be deducted idempotently.
- Calculate the balance from the initial amount plus net distribution movements and company transfers, including reversal entries, to avoid double deductions. Never filter posted ledger entries by receipt status: cancelled receipts retain their deductions and reversals.
- Keep analysis queries under their source cache prefixes and refresh the selected company's report sources on entry, focus, reconnect and every 15 seconds while visible; preserve cached content to avoid loading screens during background updates.
- Separate posted Ata deductions from excess awaiting approval; deadline projections use unrounded monthly averages and disclose their end-of-month cutoff and assumed pending approvals, never mutate ledger data to match projections.
- Ata panels and exports show the posted ledger balance without subtracting pending excess again; recalculation includes all non-cancelled distributions with integral PF partner/month coverage; no partial deduction is allowed.
- Recalculate Ata through the locked, append-only internal function from distribution triggers or the admin RPC; uncovered partner/month choices target zero, and adjustments without receipt links must count by competencia.
- Statement projections and exports use net monthly deductions including reversals, not gross outflows, so cancellations do not inflate the average.
- Distribution analysis sums partner items and discloses receipt-total discrepancies without changing historical data, so unresolved allocations remain visible.

- Manual Ata selection is an admin-only, client-locked RPC validated against the resource pool and current excess; record reversals with reasons, synchronize idempotent IR tasks and refresh all report sources.
- IR task fines are computed at display time from Brazilian calendar days after the stored business-day deadline, capped at the configured maximum; show Selic separately without inventing an interest rate.
- Ata PDF/Excel exports show the consolidated statement (`consolidarExtrato`): one net line per competência plus initial balance and transfers; reversals stay only in the in-app ledger, and the final balance must equal the full ledger.
