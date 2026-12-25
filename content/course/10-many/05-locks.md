---
title: Locks
world: bank
minutes: 10
blurb: When two writers want the same row, one waits.
---
```sessions
A: START TRANSACTION;
A: UPDATE accounts SET balance = balance - 100 WHERE id = 1;
B: UPDATE accounts SET balance = balance + 50 WHERE id = 2;
B: UPDATE accounts SET balance = balance + 50 WHERE id = 1;
A: COMMIT;
B: SELECT balance FROM accounts WHERE id = 1;
```

B's change to row 2 went straight through. Its change to row 1 had to wait until A finished. InnoDB locks **rows**, not tables, and holds each lock until the transaction **ends**.

## Two kinds

- **Shared (S)**: "I am reading this, please do not change it." Many can hold it together. `SELECT ... FOR SHARE`
- **Exclusive (X)**: "I am changing this." Only one. `UPDATE`, `DELETE`, `SELECT ... FOR UPDATE`

| | S held | X held |
|---|---|---|
| wants S | fine | waits |
| wants X | waits | waits |

## Gaps

Under REPEATABLE READ, a locking read over a range also locks the **gaps** between rows, so nobody can slip a new one in. A row lock together with the gap before it is a **next-key lock**.

```sessions
A: START TRANSACTION;
A: SELECT id FROM accounts WHERE id > 2 FOR UPDATE;
B: INSERT INTO accounts VALUES (7, 'Gita', 100);
A: COMMIT;
```

## The missing index

```predict
A runs `UPDATE accounts SET balance = 0 WHERE holder = 'Asha'` in a transaction. There is no index on holder. Can B change Deepak's row?
---
EXPLAIN UPDATE accounts SET balance = 0 WHERE holder = 'Asha';
---
- Yes, only Asha's row is locked
- No, every row A had to read is locked *
---
InnoDB locks the rows it **scans**, not only those that match. Without an index it scans them all, and one small update freezes the table. An index on the WHERE column is about locking as much as about speed.
```

## Not willing to wait?

`FOR UPDATE NOWAIT` fails at once. `FOR UPDATE SKIP LOCKED` leaves out the locked rows, which is exactly what a job queue needs: ten workers each take a different job.

```sessions
A: START TRANSACTION;
A: SELECT id FROM accounts ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED;
B: START TRANSACTION;
B: SELECT id FROM accounts ORDER BY id LIMIT 1 FOR UPDATE SKIP LOCKED;
A: COMMIT;
B: COMMIT;
```

```recall
What is the difference between a shared and an exclusive lock?
---
Many transactions can hold a shared lock on a row together, but nobody can change it. An exclusive lock is held by one, and blocks other shared and exclusive locks.
```
```recall
What is a gap lock for?
---
It locks the space between index entries, so that no other transaction can insert a row into a range you have locked. It prevents phantoms.
```
```recall
Why does an UPDATE without a useful index block so many others?
---
InnoDB locks every row it scans to find the matches, which without an index is the whole table.
```
