---
title: Grouping
db: mysql
---
## Orders per status | easy | shop
```task
Show each **status** and the number of orders as **n**, most first. Break ties by status name (use `CAST(status AS CHAR)`).
--- answer
SELECT status, COUNT(*) AS n FROM orders GROUP BY status ORDER BY n DESC, CAST(status AS CHAR);
--- hint
An ENUM sorts by its position in the list, not by its letters. That is why the CAST is there.
--- also
INSERT INTO orders (customer_id, ordered_on, status) VALUES (1, '2025-06-30', 'shipped'), (1, '2025-07-01', 'cancelled');
```
## Repeat customers | easy | shop
```task
Show the **customer_id** and number of orders (**n**) of customers with **two or more** orders, ordered by customer_id.
--- answer
SELECT customer_id, COUNT(*) AS n FROM orders GROUP BY customer_id HAVING COUNT(*) >= 2 ORDER BY customer_id;
--- hint
A condition on a group goes in HAVING.
--- also
INSERT INTO orders (customer_id, ordered_on) VALUES (8, '2025-06-30'), (8, '2025-07-01'), (7, '2025-07-01');
```
## Duplicate cities | easy | shop
```task
Find every **city** that appears **more than once** in `customers`, with how many times as **times**. Order by city.
--- answer
SELECT city, COUNT(*) AS times FROM customers GROUP BY city HAVING COUNT(*) > 1 ORDER BY city;
--- hint
This is the standard way to find duplicates of anything.
--- also
INSERT INTO customers (name, city, signed_up) VALUES ('X', 'Hubballi', '2025-06-01');
```
## Strike rate | medium | league
```task
For each player with **at least 2 innings**, show **player_id** and the strike rate as **rate**: 100 × total runs ÷ total balls, **rounded to 1 decimal**. Highest first, ties by player_id.
--- answer
SELECT player_id, ROUND(100 * SUM(runs) / SUM(balls), 1) AS rate FROM innings GROUP BY player_id HAVING COUNT(*) >= 2 ORDER BY rate DESC, player_id;
--- hint
Add up first, then divide. The average of the strike rates is a different, wrong number.
--- also
INSERT INTO innings VALUES (1, 8, 60, 20, 0), (2, 3, 4, 9, 0), (3, 3, 10, 4, 0);
```
## Status in columns | medium | shop
```task
One row per **customer_id** with three counts: **done** (delivered), **open_** (placed or shipped) and **lost** (cancelled). Order by customer_id.
--- answer
SELECT customer_id, SUM(status = 'delivered') AS done, SUM(status IN ('placed', 'shipped')) AS open_, SUM(status = 'cancelled') AS lost FROM orders GROUP BY customer_id ORDER BY customer_id;
--- hint
Put a condition inside SUM.
--- also
INSERT INTO orders (customer_id, ordered_on, status) VALUES (8, '2025-06-30', 'cancelled'), (1, '2025-07-01', 'cancelled');
```
## Days with nothing | hard | shop
```task
For each **day** from **2025-06-01 to 2025-06-08**, show the day as **d** and the number of orders as **n**, including days with **0**. Order by d.
--- answer
WITH RECURSIVE days AS (SELECT DATE('2025-06-01') AS d UNION ALL SELECT d + INTERVAL 1 DAY FROM days WHERE d < '2025-06-08') SELECT days.d, COUNT(o.id) AS n FROM days LEFT JOIN orders o ON o.ordered_on = days.d GROUP BY days.d ORDER BY days.d;
--- hint
The missing days are not in any table. Make them with a recursive CTE.
--- hint
LEFT JOIN orders to the days, and count a column of orders.
--- also
INSERT INTO orders (customer_id, ordered_on) VALUES (8, '2025-06-03'), (8, '2025-06-05'), (7, '2025-06-09');
```
