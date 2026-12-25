---
title: All or nothing
world: bank
minutes: 9
blurb: A transfer is two updates. What if the power goes between them?
---
Asha sends Bilal 500. That is two changes: take from one, add to the other. If only the first happens, 500 rupees vanish.

A **transaction** makes several statements act as one.

```sql run
START TRANSACTION;
UPDATE accounts SET balance = balance - 500 WHERE id = 1;
UPDATE accounts SET balance = balance + 500 WHERE id = 2;
COMMIT;
SELECT * FROM accounts;
```

`COMMIT` makes it permanent. `ROLLBACK` takes everything back to `START TRANSACTION`.

```sql run
START TRANSACTION;
UPDATE accounts SET balance = 0;
SELECT holder, balance FROM accounts;
ROLLBACK;
SELECT holder, balance FROM accounts;
```

A **savepoint** lets you go back only part of the way:

```sql run
START TRANSACTION;
INSERT INTO transfers (from_id, to_id, amount) VALUES (1, 4, 10);
SAVEPOINT after_first;
INSERT INTO transfers (from_id, to_id, amount) VALUES (1, 4, 9999);
ROLLBACK TO after_first;
COMMIT;
SELECT COUNT(*) FROM transfers;
```

## ACID

| Letter | Promise | Kept by |
|---|---|---|
| **A**tomicity | all of it or none of it | the undo log |
| **C**onsistency | every rule holds before and after | constraints, and your own care |
| **I**solation | others do not see it half done | locks and row versions |
| **D**urability | once committed, it survives a crash | the redo log |

```predict
MySQL runs in autocommit mode unless told otherwise. What does this leave?
---
UPDATE accounts SET balance = 1 WHERE id = 1;
ROLLBACK;
SELECT balance FROM accounts WHERE id = 1;
---
- 5000.00
- 1.00 *value
- NULL
---
Without START TRANSACTION, each statement is its own transaction and commits at once. There is nothing left to roll back.
```

```trap
`CREATE`, `ALTER`, `DROP` and `TRUNCATE` commit whatever is open, silently. Never put them in the middle of a transaction.
```

```task
In **one transaction**, move **1000** from Deepak (id 4) to Chitra (id 3), and record it in `transfers` (`from_id`, `to_id`, `amount`, `made_at` = `'2025-07-01 10:00:00'`). Commit it.
--- starter
START TRANSACTION;

COMMIT;
--- answer
START TRANSACTION; UPDATE accounts SET balance = balance - 1000 WHERE id = 4; UPDATE accounts SET balance = balance + 1000 WHERE id = 3; INSERT INTO transfers (from_id, to_id, amount, made_at) VALUES (4, 3, 1000, '2025-07-01 10:00:00'); COMMIT;
--- hint
Two UPDATEs and one INSERT between START and COMMIT.
--- must
start\s+transaction|begin
commit
```

```recall
What does ACID stand for?
---
Atomicity (all or nothing), Consistency (rules always hold), Isolation (others do not see half-done work), Durability (committed work survives a crash).
```
```recall
What is autocommit?
---
The default mode in which every statement outside START TRANSACTION commits by itself, so ROLLBACK cannot undo it.
```
