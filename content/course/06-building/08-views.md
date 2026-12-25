---
title: Views: a query with a name
world: shop
minutes: 7
blurb: Save a query, and use it as if it were a table.
---
```sql run
CREATE VIEW order_totals AS
SELECT o.id, c.name AS customer, o.status, SUM(i.qty * i.price) AS total
FROM orders o
JOIN customers c ON c.id = o.customer_id
JOIN order_items i ON i.order_id = o.id
GROUP BY o.id;
SELECT * FROM order_totals WHERE total > 1000 ORDER BY total DESC;
```

A view stores the **query**, not the rows. Each time you read it, the query runs again, so it is never out of date.

```predict
We made the view. Now a new item is added to order 11. Does the view know?
---
CREATE VIEW t AS SELECT order_id, SUM(qty) AS n FROM order_items GROUP BY order_id;
INSERT INTO order_items VALUES (11, 5, 6, 149.50);
SELECT n FROM t WHERE order_id = 11;
---
- 4, the old count
- 10 *value
- The view must be refreshed first
---
A view is only a saved question. Ask it again and you get the answer as of now.
```

What are they good for?

- **Shorter queries.** The four-table join is written once.
- **Hiding.** Give the interns a view without salaries, and no access to the table itself.
- **Stability.** Split a table in two and keep a view with the old name, so old code still runs.

A view is not faster. MySQL has no **materialised** views, which store their rows. When a report is too slow, people keep a summary table and refresh it on a timer.

```note
You can update through a simple view on one table. Views with GROUP BY, DISTINCT, aggregates or UNION are read-only.
```

```task
Create a view called **in_stock** with the columns **id**, **name** and **price** of products whose stock is above 0.
--- starter
CREATE VIEW
--- answer
CREATE VIEW in_stock AS SELECT id, name, price FROM products WHERE stock > 0; SELECT * FROM in_stock;
--- hint
`CREATE VIEW in_stock AS SELECT ...`. Add `SELECT * FROM in_stock;` after it to see it.
```

```recall
Does a view store data?
---
No. It stores the query and runs it each time. A materialised view would store rows, but MySQL does not have them.
```
```recall
Give two good reasons to create a view.
---
To hide complexity (a long join gets a name), to limit what people can see, or to keep old queries working after the tables change. Any two.
```
