---
title: Selecting and filtering
db: mysql
---
## Cheap and in stock | easy | shop
```task
Show **name** and **price** of products that cost **less than 300** and have stock **above 0**, cheapest first.
--- answer
SELECT name, price FROM products WHERE price < 300 AND stock > 0 ORDER BY price;
--- hint
Two conditions joined with AND, then ORDER BY.
--- also
INSERT INTO products (name, category, price, stock) VALUES ('Edge', 'home', 300, 5), ('Chalk', 'stationery', 20, 9), ('Gone', 'home', 10, 0);
```
## No email on file | easy | shop
```task
Show the **name** and **city** of customers who have **not given an email**, in order of name.
--- answer
SELECT name, city FROM customers WHERE email IS NULL ORDER BY name;
--- hint
`= NULL` never works. Which operator does?
--- also
INSERT INTO customers (name, email, city, signed_up) VALUES ('Blank', '', 'Pune', '2025-06-01'), ('Zed', NULL, 'Goa', '2025-06-01');
```
## Second page, please | easy | shop
```task
Products are listed by price from high to low, **3 per page** (equal prices by `id`). Show **name** and **price** for **page 2**.
--- answer
SELECT name, price FROM products ORDER BY price DESC, id LIMIT 3 OFFSET 3;
--- hint
Page 2 skips the first three.
--- also
INSERT INTO products (name, category, price, stock) VALUES ('Lamp', 'home', 899, 5), ('Bench', 'home', 5000, 9);
```
## Price bands | easy | shop
```task
For every product show **name** and **band**: `'low'` under 200, `'middle'` from 200 to 799.99, `'high'` from 800 up. Order by `id`.
--- answer
SELECT name, CASE WHEN price < 200 THEN 'low' WHEN price < 800 THEN 'middle' ELSE 'high' END AS band FROM products ORDER BY id;
--- hint
CASE stops at the first true line, so go from low to high.
--- also
INSERT INTO products (name, category, price, stock) VALUES ('A', 'home', 200, 5), ('B', 'home', 800, 9), ('C', 'home', 799.99, 1);
```
## First of the quarter | medium | shop
```task
Show the **id** and **ordered_on** of orders placed in **April, May or June 2025**, written so that an index on `ordered_on` could be used. Order by date, then id.
--- answer
SELECT id, ordered_on FROM orders WHERE ordered_on >= '2025-04-01' AND ordered_on < '2025-07-01' ORDER BY ordered_on, id;
--- hint
Compare the column itself with two dates.
--- ban
month\s*\(
quarter\s*\(
--- also
INSERT INTO orders (customer_id, ordered_on) VALUES (1, '2025-06-30'), (1, '2025-07-01'), (1, '2024-05-05');
```
## Not out, and quick | medium | league
```task
Show **player_id** and **runs** for innings where the player was **not out** and scored **more runs than balls faced**, highest runs first, ties by player_id.
--- answer
SELECT player_id, runs FROM innings WHERE not_out = 1 AND runs > balls ORDER BY runs DESC, player_id;
--- hint
You can compare two columns of the same row.
--- also
INSERT INTO innings VALUES (6, 1, 30, 30, 1), (6, 2, 91, 40, 0), (6, 3, 25, 10, 1);
```
