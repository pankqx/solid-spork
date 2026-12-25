---
title: Indexes and transactions
---
```recall
How does an index make a query fast?
---
It is a sorted B+tree over the column, so finding a value takes a few page reads instead of reading the whole table.
```
```recall
What does an index cost?
---
Space, memory, and extra work on every insert, update and delete.
```
```recall
Clustered or non-clustered index: what is the difference?
---
A clustered index is the table itself in key order; there is one. A non-clustered (secondary) index is separate and points back to the row; in InnoDB through the primary key.
```
```recall
There is an index on (a, b). Which of these can use it: a = 1; b = 2; a = 1 AND b = 2?
---
The first and the third. b alone breaks the leftmost prefix rule.
```
```recall
Your query has an index but does not use it. Name reasons.
---
A function or arithmetic on the column, a type mismatch, a leading %, OR over columns without indexes, not the leftmost column, or the condition matches most of the table.
```
```recall
Explain the isolation levels.
---
READ UNCOMMITTED allows dirty reads. READ COMMITTED stops them. REPEATABLE READ also gives the same rows again in one transaction. SERIALIZABLE also stops phantoms by locking. MySQL's default is REPEATABLE READ.
```
```recall
What is a deadlock, and how do you handle one?
---
Transactions waiting for each other in a circle. InnoDB rolls one back with error 1213. Retry it; take locks in a fixed order and keep transactions short.
```
```recall
Two users buy the last item at the same moment. How do you stop overselling?
---
One conditional update: <code>UPDATE items SET stock = stock - 1 WHERE id = ? AND stock &gt; 0</code>, and check that one row changed. Or lock the row with SELECT ... FOR UPDATE inside a transaction.
```
```recall
How is a commit made durable without writing all the pages?
---
Its log records are flushed to the redo log first. After a crash the log is replayed.
```
