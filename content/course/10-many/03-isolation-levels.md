---
title: Four levels of isolation
world: bank
minutes: 10
blurb: Choose how much of other people's work you are willing to see.
---
The SQL standard names four levels. Each one rules out more accidents, and costs a little more waiting.

| Level | Dirty read | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | possible | possible | possible |
| READ COMMITTED | no | possible | possible |
| REPEATABLE READ | no | no | possible in the standard, **not** for plain reads in InnoDB |
| SERIALIZABLE | no | no | no |

MySQL uses **REPEATABLE READ** unless you change it. PostgreSQL, Oracle and SQL Server use READ COMMITTED.

Run this. Then change the *Isolation level* menu to READ COMMITTED and run it again. The third line will answer differently.

```sessions level=REPEATABLE READ
B: START TRANSACTION;
B: SELECT balance FROM accounts WHERE id = 1;
A: UPDATE accounts SET balance = 1 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
B: COMMIT;
B: SELECT balance FROM accounts WHERE id = 1;
```

Under REPEATABLE READ, B works with a **snapshot** taken at its first read. The world outside moves on, and B sees it only after committing.

SERIALIZABLE goes further: a plain `SELECT` inside a transaction also locks what it reads, so writers must wait.

```sessions level=SERIALIZABLE
B: START TRANSACTION;
B: SELECT balance FROM accounts WHERE id = 1;
A: UPDATE accounts SET balance = 1 WHERE id = 1;
B: COMMIT;
```

You set it for your own session:

```sql
SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED;
SELECT @@transaction_isolation;
```

```quiz
A nightly report runs ten queries and the totals must agree with each other. Which level is the least that will do?
- READ COMMITTED
- REPEATABLE READ *
- READ UNCOMMITTED
---
All ten queries, in one transaction, read the same snapshot. Nobody has to wait for the report, either.
```

```recall
What is MySQL's default isolation level?
---
REPEATABLE READ. Most other databases default to READ COMMITTED.
```
```recall
Under REPEATABLE READ in InnoDB, when is the snapshot taken?
---
At the first consistent read of the transaction, not at START TRANSACTION (unless you add WITH CONSISTENT SNAPSHOT).
```
```recall
Which level stops all three read problems, and how does it do it in MySQL?
---
SERIALIZABLE. Plain SELECTs in a transaction take shared locks, so conflicting writers have to wait.
```
