---
title: When a join makes totals lie
world: shop
minutes: 9
blurb: The most expensive bug in reporting, and how to smell it.
---
Joining to a "many" side repeats the "one" side. If you then add something up from the "one" side, you add it more than once.

Let us give the shop delivery fees, one per order:

```sql run
ALTER TABLE orders ADD COLUMN fee INT NOT NULL DEFAULT 40;
SELECT SUM(fee) AS right_answer FROM orders;
```

```predict
Twelve orders at 40 each is 480. What does this say?
---
SELECT SUM(40) AS fees
FROM orders o
JOIN order_items i ON i.order_id = o.id;
---
- 480
- 880 *value
- 40
---
The join gives one row per **item**, and there are 22 items. Each order's fee is counted once per item. Nothing warns you: the number simply looks a bit too good.
```

This is called **fan-out**. The cure is to bring each side down to one row per order before joining.

```sql run
SELECT SUM(o.fee) AS fees, SUM(t.goods) AS goods
FROM orders o
JOIN (
  SELECT order_id, SUM(qty * price) AS goods
  FROM order_items
  GROUP BY order_id
) t ON t.order_id = o.id;
```

```trap
`SUM(DISTINCT o.fee)` is not a cure. Two orders with the same fee would be counted once.
```

Ask yourself at each join: **one row of my result is one what?** One order? One item? Before the join it was an order; after it, an item. If the answer changed, be careful with SUM, COUNT and AVG.

```task
Count the **orders** and the **items** for each customer who has ordered: **name**, **orders**, **items** (number of order lines). Order by name.
--- starter
SELECT c.name, COUNT(o.id) AS orders, COUNT(i.product_id) AS items
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items i ON i.order_id = o.id
GROUP BY c.id
ORDER BY c.name;
--- answer
SELECT c.name, COUNT(DISTINCT o.id) AS orders, COUNT(i.product_id) AS items FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id GROUP BY c.id ORDER BY c.name;
--- hint
Each order appears once per item. Count the **different** orders.
```

```recall
What is join fan-out?
---
Joining to a table with many matching rows repeats the rows of the first table, so sums and counts of the first table come out too large.
```
```recall
How do you add up values from both sides of a one-to-many join safely?
---
Aggregate the many side in a subquery first, so it has one row per key, and then join.
```
