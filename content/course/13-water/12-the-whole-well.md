---
title: The whole well
world: shop
minutes: 12
blurb: One query, followed from the rim to the water. You know every part of this now.
---
Somebody opens a shop page. The app runs:

```sql run
SELECT c.name, COUNT(DISTINCT o.id) AS orders, SUM(i.qty * i.price) AS spent
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items i ON i.order_id = o.id
WHERE c.city = 'Bengaluru' AND o.status <> 'cancelled'
GROUP BY c.id
ORDER BY spent DESC
LIMIT 5;
```

1. It borrows a **connection** from the pool and sends a **prepared statement**, so no input can become SQL. *(levels 1, 8)*
2. The **parser** checks the words. The **optimiser** weighs the plans with its statistics and picks an order for the joins. *(1, 9, 13)*
3. The **executor** walks down a **B+tree** to the customers, then through the foreign-key index to their orders, then to the items. *(9)*
4. Each page is looked for in the **buffer pool**. Most are there. *(13)*
5. Someone is updating one of those orders right now. MVCC shows us the **version** before the change, and nobody waits. *(10)*
6. The rows are **grouped** without counting anything twice, sorted and cut to five. *(3, 4)*
7. The tables behind it say each fact once, and **constraints** kept the nonsense out. *(6, 7)*
8. The page also shows a product description that came from **MongoDB**, one document in one read. *(11)*
9. That night the primary fails. The **replica** takes over, because the **log** was already there. *(13)*

That is a database. Not magic: steps, one below another.

```task
One last question that needs several levels at once. For each **city**, find the customer who has **spent the most** (sum of `qty * price`, not counting **cancelled** orders). Show **city**, **name** and **spent**, ordered by city. No ties occur.
--- starter
WITH spend AS (

)
SELECT city, name, spent
FROM spend
--- answer
WITH spend AS (SELECT c.city, c.name, SUM(i.qty * i.price) AS spent, ROW_NUMBER() OVER (PARTITION BY c.city ORDER BY SUM(i.qty * i.price) DESC) AS place FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id WHERE o.status <> 'cancelled' GROUP BY c.id) SELECT city, name, spent FROM spend WHERE place = 1 ORDER BY city;
--- hint
First the spending per customer: two joins, a filter and `GROUP BY c.id`.
--- hint
Then `ROW_NUMBER() OVER (PARTITION BY city ORDER BY spent DESC)`, and keep number 1.
```

## Where to go from here

- Build the **projects**. Nothing makes knowledge stay like a thing you made.
- Come back for the **daily dip**. You will forget most of this in a month unless it is asked of you again. That is not a flaw in you. It is how memory works.
- Read *Designing Data-Intensive Applications* by Martin Kleppmann. You are ready for it.
- Read the real manuals. After this course they are no longer frightening.

```recall
Name the parts of MySQL a query passes through, from the client to the disk.
---
Connection, parser, optimiser, executor, storage engine (InnoDB), index B+tree, buffer pool, and data pages on disk.
```
```recall
Which two mechanisms let a reader see consistent data while someone is writing, and let committed work survive a crash?
---
MVCC with the undo log for consistent reads, and write-ahead logging with the redo log for durability.
```
