---
title: Deadlocks
world: bank
minutes: 9
blurb: You are waiting for me, and I am waiting for you.
---
```sessions
A: START TRANSACTION;
B: START TRANSACTION;
A: UPDATE accounts SET balance = balance - 10 WHERE id = 1;
B: UPDATE accounts SET balance = balance - 20 WHERE id = 2;
A: UPDATE accounts SET balance = balance + 10 WHERE id = 2;
B: UPDATE accounts SET balance = balance + 20 WHERE id = 1;
A: COMMIT;
A: SELECT id, balance FROM accounts WHERE id < 3;
```

A holds row 1 and wants row 2. B holds row 2 and wants row 1. Neither can ever move. InnoDB notices the circle at once, picks a **victim**, rolls back its whole transaction with error **1213**, and lets the other go on.

A deadlock is not a bug in MySQL, and not a disaster. It is a normal event that your code must expect:

```js
for (let attempt = 1; attempt <= 3; attempt++) {
  try { return await transfer(a, b, amount) }
  catch (e) { if (e.errno !== 1213 || attempt === 3) throw e }
}
```

## Fewer of them

1. **Always take locks in the same order.** If every transfer updates the smaller id first, the circle cannot form.
2. **Keep transactions short.** No web requests, no waiting for people.
3. **Use indexes**, so that you lock few rows.
4. Lock everything you need at the start with `SELECT ... FOR UPDATE`.

The four conditions from your operating systems book are all here: mutual exclusion, hold and wait, no preemption, circular wait. Rule 1 breaks the last one. The victim rollback breaks "no preemption".

```quiz
Error 1205 says "Lock wait timeout exceeded". How is it different from 1213?
- It is the same thing
- Nobody was in a circle; the other transaction just held the lock for too long *
- The server is out of memory
---
After 50 seconds (by default) MySQL gives up on that **statement**. The transaction is still open, unlike after a deadlock. Look for a long transaction somewhere else.
```

```task
Write the transfer of **300 from Deepak (4) to Asha (1)** in one transaction, locking in the safe order: **the smaller id first**.
--- starter
START TRANSACTION;

COMMIT;
--- answer
START TRANSACTION; UPDATE accounts SET balance = balance + 300 WHERE id = 1; UPDATE accounts SET balance = balance - 300 WHERE id = 4; COMMIT;
--- hint
Update id 1 before id 4, even though the money goes the other way.
--- must
id\s*=\s*1\b[\s\S]*id\s*=\s*4\b
```

```recall
What is a deadlock, and what does InnoDB do about it?
---
Two or more transactions wait for each other in a circle. InnoDB detects it, rolls back one of them with error 1213, and the others continue.
```
```recall
What is the simplest way to avoid deadlocks?
---
Make every transaction lock rows in the same order, for example by ascending id. Also keep transactions short, and be ready to retry.
```
