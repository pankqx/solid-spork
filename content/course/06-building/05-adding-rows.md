---
title: Adding rows, and adding or updating
world: shop
minutes: 9
blurb: INSERT has more moods than you think.
---
Always name the columns. If someone adds a column next month, your insert still works.

```sql run
INSERT INTO products (name, category, price, stock)
VALUES ('Mango pickle', 'grocery', 210.00, 18),
       ('Brass bell', 'home', 340.00, 7);
SELECT * FROM products WHERE id > 10;
```

Several rows in one statement are much faster than one statement each, because the server commits once instead of many times.

You can insert the result of a query:

```sql run
CREATE TABLE low_stock (product_id INT PRIMARY KEY, name VARCHAR(50), stock INT);
INSERT INTO low_stock
SELECT id, name, stock FROM products WHERE stock < 10;
SELECT * FROM low_stock;
```

## Insert, or update if it is there

This is called an **upsert**. Counting page views, saving a setting, syncing from another system: all need it.

```sql run
CREATE TABLE views (page VARCHAR(30) PRIMARY KEY, hits INT NOT NULL);
INSERT INTO views VALUES ('home', 1) ON DUPLICATE KEY UPDATE hits = hits + 1;
INSERT INTO views VALUES ('home', 1) ON DUPLICATE KEY UPDATE hits = hits + 1;
INSERT INTO views VALUES ('about', 1) ON DUPLICATE KEY UPDATE hits = hits + 1;
SELECT * FROM views;
```

It is one statement, so two visitors at the same moment cannot both decide that the row is missing.

```predict
`REPLACE` looks similar. The row has a note; the new one does not mention it. What is the note afterwards?
---
CREATE TABLE s (id INT PRIMARY KEY, val INT, note VARCHAR(20));
INSERT INTO s VALUES (1, 5, 'keep me');
REPLACE INTO s (id, val) VALUES (1, 6);
SELECT note FROM s;
---
- keep me
- NULL *value
- An error
---
REPLACE deletes the old row and inserts a new one. Columns you did not mention fall back to their default, and ON DELETE CASCADE can fire. Prefer ON DUPLICATE KEY UPDATE.
```

`INSERT IGNORE` skips rows that break a rule and carries on. It hides real mistakes too, so use it with care.

```task
A delivery arrives: product **7** (Jaggery) has **50** in stock now, and there is a new product with id **30**, *Sesame oil*, category *grocery*, price **260.00**, stock **20**. Do both in **one** INSERT that updates only the **stock** when the id exists. For Jaggery, send the same name, category and price it has now (95.00).
--- starter
INSERT INTO products (id, name, category, price, stock)
VALUES
--- answer
INSERT INTO products (id, name, category, price, stock) VALUES (7, 'Jaggery 1kg', 'grocery', 95.00, 50), (30, 'Sesame oil', 'grocery', 260.00, 20) AS new ON DUPLICATE KEY UPDATE stock = new.stock;
--- hint
Give the new rows a name: `VALUES (...), (...) AS new`.
--- hint
Then `ON DUPLICATE KEY UPDATE stock = new.stock`.
```

```recall
What is an upsert, and how does MySQL spell it?
---
Insert a row, or update it if its key already exists: <code>INSERT ... ON DUPLICATE KEY UPDATE ...</code>.
```
```recall
Why is REPLACE risky?
---
It deletes the old row and inserts a new one, so columns you leave out are lost and delete rules can fire.
```
