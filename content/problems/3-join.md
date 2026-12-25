---
title: Joining
db: mysql
---
## What was in the box? | easy | shop
```task
For order **1**, show the product **name**, **qty** and line total as **line** (`qty * price` from the order). Order by name.
--- answer
SELECT p.name, i.qty, i.qty * i.price AS line FROM order_items i JOIN products p ON p.id = i.product_id WHERE i.order_id = 1 ORDER BY p.name;
--- hint
Use the price in `order_items`, not today's price.
--- also
INSERT INTO order_items VALUES (1, 9, 1, 700);
```
## Never sold | easy | shop
```task
Show the **name** of every product that has **never** been ordered, in order of name.
--- answer
SELECT p.name FROM products p LEFT JOIN order_items i ON i.product_id = p.id WHERE i.order_id IS NULL ORDER BY p.name;
--- hint
LEFT JOIN and look for NULL, or NOT EXISTS.
--- also
INSERT INTO products (name, category, price, stock) VALUES ('Unloved', 'home', 1, 1);
```
## Customers and their count | medium | shop
```task
For **every** customer show **name** and the number of orders that were **not cancelled** as **n**, including customers with 0. Order by n (largest first), then name.
--- answer
SELECT c.name, COUNT(o.id) AS n FROM customers c LEFT JOIN orders o ON o.customer_id = c.id AND o.status <> 'cancelled' GROUP BY c.id ORDER BY n DESC, c.name;
--- hint
If the condition on status goes in WHERE, some customers disappear.
--- also
INSERT INTO orders (customer_id, ordered_on, status) VALUES (8, '2025-06-03', 'cancelled');
```
## Bought together | hard | shop
```task
Which **pairs** of products appear in the same order? Show the two ids as **a** and **b** with **a < b**, and in how many orders as **times**, only for pairs seen **at least twice**. Order by times (largest first), a, b.
--- answer
SELECT x.product_id AS a, y.product_id AS b, COUNT(*) AS times FROM order_items x JOIN order_items y ON y.order_id = x.order_id AND x.product_id < y.product_id GROUP BY x.product_id, y.product_id HAVING COUNT(*) >= 2 ORDER BY times DESC, a, b;
--- hint
Join `order_items` to itself on the order.
--- also
INSERT INTO order_items VALUES (4, 1, 1, 320), (7, 1, 1, 320), (10, 5, 1, 150);
```
## Home and away | medium | league
```task
For each match with a winner show the match **id**, the **winner**'s name, and the **loser**'s name. Order by id.
--- answer
SELECT m.id, w.name AS winner, l.name AS loser FROM matches m JOIN teams w ON w.id = m.winner_id JOIN teams l ON l.id = IF(m.winner_id = m.home_id, m.away_id, m.home_id) ORDER BY m.id;
--- hint
The loser is whichever of home and away is not the winner. `IF(...)` can go in the join condition.
--- also
INSERT INTO matches VALUES (7, '2025-02-20', 3, 1, 1), (8, '2025-02-21', 3, 1, 3);
```
## The whole table | hard | league
```task
Build the league table: for every team **name**, **played**, **won**, and **points** (2 for a win, 1 for a match without a winner). Order by points (largest first), then name.
--- answer
SELECT t.name, COUNT(m.id) AS played, SUM(m.winner_id <=> t.id) AS won, SUM(CASE WHEN m.winner_id = t.id THEN 2 WHEN m.id IS NOT NULL AND m.winner_id IS NULL THEN 1 ELSE 0 END) AS points FROM teams t LEFT JOIN matches m ON t.id IN (m.home_id, m.away_id) GROUP BY t.id ORDER BY points DESC, t.name;
--- hint
A team plays when it is home or away: `ON t.id IN (m.home_id, m.away_id)`.
--- hint
Use CASE inside SUM for the points.
--- also
INSERT INTO matches VALUES (7, '2025-02-20', 3, 1, 1), (8, '2025-02-21', 3, 4, NULL);
```
