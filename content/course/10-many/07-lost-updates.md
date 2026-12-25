---
title: The lost update, and three cures
world: bank
minutes: 10
blurb: The bug behind double bookings and wrong stock counts.
---
Two shop assistants each sell one item. Each program reads the number, subtracts one, and writes the result.

```sessions
A: START TRANSACTION;
B: START TRANSACTION;
A: SELECT balance FROM accounts WHERE id = 3;
B: SELECT balance FROM accounts WHERE id = 3;
A: UPDATE accounts SET balance = 749 WHERE id = 3;
A: COMMIT;
B: UPDATE accounts SET balance = 749 WHERE id = 3;
B: COMMIT;
B: SELECT balance FROM accounts WHERE id = 3;
```

750, minus one, minus one, is 749? One sale is lost, and no error appeared. The gap between **reading** and **writing** is the problem.

## Cure 1: let the database do the sum

```sql run
UPDATE accounts SET balance = balance - 1 WHERE id = 3 AND balance >= 1;
```

One statement, no gap. Check the number of affected rows: 0 means there was nothing left. Use this whenever you can.

## Cure 2: lock first (pessimistic)

When the decision is too complicated for one UPDATE, lock the row as you read it:

```sessions
A: START TRANSACTION;
A: SELECT balance FROM accounts WHERE id = 3 FOR UPDATE;
B: START TRANSACTION;
B: SELECT balance FROM accounts WHERE id = 3 FOR UPDATE;
A: UPDATE accounts SET balance = 749 WHERE id = 3;
A: COMMIT;
B: UPDATE accounts SET balance = 748 WHERE id = 3;
B: COMMIT;
```

B had to wait, so it read 749 and not 750. Good when clashes are common.

## Cure 3: check at the end (optimistic)

Give each row a version number. Write only if it has not changed since you read it:

```sql run
ALTER TABLE accounts ADD COLUMN version INT NOT NULL DEFAULT 1;
UPDATE accounts SET balance = 700, version = version + 1 WHERE id = 3 AND version = 1;
UPDATE accounts SET balance = 650, version = version + 1 WHERE id = 3 AND version = 1;
SELECT * FROM accounts WHERE id = 3;
```

The second UPDATE changed 0 rows. The program sees that, reads again and retries. No locks are held while a person is filling in a form. Good when clashes are rare.

```quiz
A web page shows a form for editing a profile. The user may take ten minutes. Which cure fits?
- `SELECT ... FOR UPDATE` when the page opens
- A version column, checked when they press Save *
- `balance = balance - 1`
---
You must never hold a lock while a person thinks. If the version has changed, tell them that someone else edited it.
```

```task
Seat booking. The table is in the starter. Write **one** UPDATE that books seat **12** for **'Ravi'**, but **only if it is still free** (`booked_by` is NULL).
--- starter
CREATE TABLE seats (seat_no INT PRIMARY KEY, booked_by VARCHAR(20));
INSERT INTO seats VALUES (11, 'Asha'), (12, NULL), (13, NULL);
--- answer
CREATE TABLE seats (seat_no INT PRIMARY KEY, booked_by VARCHAR(20)); INSERT INTO seats VALUES (11, 'Asha'), (12, NULL), (13, NULL); UPDATE seats SET booked_by = 'Ravi' WHERE seat_no = 12 AND booked_by IS NULL;
--- hint
Put the check in the WHERE: `AND booked_by IS NULL`.
--- must
booked_by\s+is\s+null
--- why
If two people press the button together, one UPDATE changes 1 row and the other changes 0. The database decides the winner.
```

```recall
What is a lost update?
---
Two transactions read the same value, both change it, and the second write overwrites the first without knowing about it.
```
```recall
Pessimistic or optimistic locking: when do you use each?
---
Pessimistic (SELECT ... FOR UPDATE) when clashes are likely and the work is short. Optimistic (a version column checked on write) when clashes are rare or a person is involved.
```
```recall
What is the simplest protection against lost updates for a counter?
---
Do the arithmetic in the UPDATE itself: <code>SET n = n - 1 WHERE id = ? AND n &gt; 0</code>, and check the affected rows.
```
