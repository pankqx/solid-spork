---
title: Comparing a row with its neighbours
world: shop
minutes: 8
blurb: LAG looks back, LEAD looks ahead. Growth and gaps become one-liners.
---
How long does each customer wait between orders? You need the row before this one.

```sql run
SELECT customer_id, ordered_on,
  LAG(ordered_on) OVER (PARTITION BY customer_id ORDER BY ordered_on) AS previous,
  DATEDIFF(ordered_on, LAG(ordered_on) OVER (PARTITION BY customer_id ORDER BY ordered_on)) AS gap
FROM orders
ORDER BY customer_id, ordered_on;
```

The first order of each customer has nothing before it, so `LAG` gives NULL. `LAG(x, 2)` looks two rows back, and `LAG(x, 1, 0)` uses 0 instead of NULL.

Month over month is the same idea on top of a grouped result:

```sql run
WITH monthly AS (
  SELECT DATE_FORMAT(o.ordered_on, '%Y-%m') AS month, SUM(i.qty * i.price) AS money
  FROM orders o JOIN order_items i ON i.order_id = o.id
  WHERE o.status <> 'cancelled'
  GROUP BY month
)
SELECT month, money,
  money - LAG(money) OVER (ORDER BY month) AS change_in_money
FROM monthly
ORDER BY month;
```

```quiz
You want the days until each customer's **next** order. Which function?
- LAG
- LEAD *
- FIRST_VALUE
---
LEAD looks at following rows. `LEAD(ordered_on)` in the same window gives the next date.
```

```note
**Streaks.** Give dates a row number and subtract it, as days, from the date. Days in a row all give the same answer, so you can group by it. This "gaps and islands" trick finds login streaks, winning runs and seats next to each other. There is a practice problem for it.
```

```task
For each order show **id**, **customer_id**, and **repeat_order**: `'yes'` if the customer has an earlier order (by date), otherwise `'no'`. Order by `id`.
--- starter
SELECT id, customer_id
FROM orders
ORDER BY id;
--- answer
SELECT id, customer_id, IF(LAG(id) OVER (PARTITION BY customer_id ORDER BY ordered_on, id) IS NULL, 'no', 'yes') AS repeat_order FROM orders ORDER BY id;
--- hint
If `LAG(id)` is NULL there was no earlier order.
--- hint
Wrap it in `IF(... IS NULL, 'no', 'yes')` or a `CASE`.
```

```recall
What do LAG and LEAD do?
---
LAG gives a value from an earlier row in the window, LEAD from a later one. Both return NULL, or a default you set, when there is no such row.
```
```recall
What is the "gaps and islands" trick?
---
Subtract a row number from a date or number. Consecutive values share the same result, so grouping by it finds each unbroken run.
```
