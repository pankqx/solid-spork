---
title: The cost of reading everything
world: rides
minutes: 8
blurb: You have six thousand taxi rides now. Watch the "read" number.
---
Find one ride by its phone number.

```sql run
SELECT id, city, fare FROM rides WHERE phone = (SELECT phone FROM rides WHERE id = 4321);
```

Look at the right end of the result bar: *1 row, about 6,000 read*. MySQL had no choice. The rows are not sorted by phone, so it looked at every one. This is a **full table scan**.

Now by primary key:

```sql run
SELECT id, city, fare FROM rides WHERE id = 4321;
```

One row read. Same table, same single answer, and six thousand times less work. With six million rows, that is the gap between a millisecond and several seconds.

## Why rows read matters more than rows returned

A database does not read rows from disk one at a time. It reads **pages** of 16 KB, each holding perhaps a hundred rows. Rough costs:

| From | Time for one page |
|---|---|
| Memory | about a ten-thousandth of a millisecond |
| A good SSD | about a tenth of a millisecond |
| A spinning disk | about ten milliseconds |

So speed is mostly about **touching fewer pages**. In this course we count rows read. It is honest and does not depend on how fast your laptop is.

```predict
How much does LIMIT help here? There is no index on fare.
---
SELECT id, fare FROM rides ORDER BY fare LIMIT 1;
---
- It reads 1 row
- It reads all 6,000 rows *
- It reads 16 rows
---
To know which fare is smallest, it must look at them all. LIMIT cuts what is **returned**. It cuts what is **read** only when the rows already come in the right order.
```

```task
Fetch **id**, **city** and **fare** of ride **2500**, in the way that reads a single row.
--- starter
SELECT id, city, fare
FROM rides
--- answer
SELECT id, city, fare FROM rides WHERE id = 2500;
--- hint
`id` is the primary key.
```

```recall
What is a full table scan?
---
Reading every row (every page) of a table to find the matches, because no index can narrow it down.
```
```recall
What unit does InnoDB read and write?
---
A page, 16 KB by default, that holds many rows. Speed is mostly the number of pages touched.
```
