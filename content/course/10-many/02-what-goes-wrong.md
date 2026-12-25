---
title: What goes wrong together
world: bank
minutes: 10
blurb: Four accidents that only happen when two people work at the same time.
---
Below are two **sessions**, A and B: two people connected to the same bank. Press the button to run one line at a time, and watch both sides.

## Dirty read

B reads something that A has not committed, and A then takes it back.

```sessions level=READ UNCOMMITTED
A: START TRANSACTION;
A: UPDATE accounts SET balance = 99999 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
A: ROLLBACK;
B: SELECT balance FROM accounts WHERE id = 1;
```

B saw 99999, a balance that never existed.

## Non-repeatable read

B reads the same row twice in one transaction, and gets two answers.

```sessions level=READ COMMITTED
B: START TRANSACTION;
B: SELECT balance FROM accounts WHERE id = 1;
A: UPDATE accounts SET balance = 1 WHERE id = 1;
B: SELECT balance FROM accounts WHERE id = 1;
B: COMMIT;
```

Half of B's report used 5000 and the other half used 1.

## Phantom read

B asks the same question twice, and a new row has appeared.

```sessions level=READ COMMITTED
B: START TRANSACTION;
B: SELECT COUNT(*) FROM accounts WHERE balance > 2000;
A: INSERT INTO accounts VALUES (9, 'Zoya', 8000);
B: SELECT COUNT(*) FROM accounts WHERE balance > 2000;
B: COMMIT;
```

## Lost update

Both read 5000. Both add to what they read. One of the additions disappears. This is so common that it has a step of its own.

```quiz
B runs the same SELECT twice in a transaction. The second time, one row's value has changed. What is it called?
- Dirty read
- Non-repeatable read *
- Phantom read
---
A **changed** row is a non-repeatable read. A row that **appears or disappears** is a phantom. Seeing **uncommitted** data is a dirty read.
```

```recall
What is a dirty read?
---
Reading a change that another transaction has not committed and may still roll back.
```
```recall
Non-repeatable read or phantom: what is the difference?
---
Non-repeatable: a row you read before now has different values. Phantom: the set of rows matching your condition has changed.
```
