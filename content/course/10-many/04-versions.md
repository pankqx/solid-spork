---
title: Readers and writers who never meet
world: bank
minutes: 9
blurb: How can B read a row while A is changing it? There is more than one copy.
---
```sessions level=REPEATABLE READ
A: START TRANSACTION;
A: UPDATE accounts SET balance = 1 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
A: COMMIT;
B: SELECT balance FROM accounts WHERE id = 1;
```

A held a lock on the row, and B read it anyway, at once, and saw the old value. This is **multi-version concurrency control**, or MVCC.

When A changes the row, InnoDB keeps the old version in the **undo log**. Every row secretly carries the number of the transaction that last wrote it, and a pointer to the version before. A reader follows the pointers back until it finds a version it is allowed to see.

- **Readers do not block writers. Writers do not block readers.** Only two writers of the same row get in each other's way.
- The same undo log is what makes `ROLLBACK` possible.

## The cost

Old versions must be kept while anyone might still need them. A transaction left open for hours, perhaps by someone who went to lunch, stops the clean-up (called **purge**), and the undo log grows and grows.

```quiz
B's transaction began this morning and is still open. Why does the database get slower?
- B's old locks block everyone
- Old row versions pile up, because B might still ask for them *
- It uses too many connections
---
Keep transactions short. Never wait for a human being inside one.
```

## The odd one out

A plain `SELECT` reads the snapshot. But `UPDATE`, `DELETE` and `SELECT ... FOR UPDATE` always work on the **newest committed** version. They have to, or they would overwrite other people's changes.

```sessions level=REPEATABLE READ
B: START TRANSACTION;
B: SELECT balance FROM accounts WHERE id = 1;
A: UPDATE accounts SET balance = 9000 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
B: UPDATE accounts SET balance = balance + 1 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
B: COMMIT;
```

B saw 5000, added 1, and got 9001. Surprising, and correct.

```recall
What is MVCC?
---
Keeping several versions of a row, so that readers see a consistent older version while someone else is writing. Readers and writers do not block each other.
```
```recall
What is the undo log used for?
---
To roll back a transaction, and to rebuild older row versions for readers with an older snapshot.
```
```recall
Why are long-running transactions harmful even if they only read?
---
InnoDB must keep every old row version they might need, so the undo log grows and queries slow down.
```
