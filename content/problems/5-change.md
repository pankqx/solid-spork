---
title: Building and changing
db: mysql
---
## A tidy schema | medium | empty
```task
Create two tables. **drivers**: `id` whole number primary key auto increment, `licence` text up to 20, required, unique. **trips**: `id` whole number primary key auto increment, `driver_id` whole number required, linked to drivers, `km` `DECIMAL(6,1)`, required, must be **above 0**.
--- answer
CREATE TABLE drivers (id INT PRIMARY KEY AUTO_INCREMENT, licence VARCHAR(20) NOT NULL UNIQUE); CREATE TABLE trips (id INT PRIMARY KEY AUTO_INCREMENT, driver_id INT NOT NULL, km DECIMAL(6,1) NOT NULL CHECK (km > 0), FOREIGN KEY (driver_id) REFERENCES drivers(id));
--- hint
`CHECK (km > 0)` and `FOREIGN KEY (driver_id) REFERENCES drivers(id)`.
```
## Keep the newest | hard | empty
```task
The table in the starter has the same email several times. With **one DELETE**, keep only the row with the **largest id** for each email.
--- starter
CREATE TABLE signups (id INT PRIMARY KEY, email VARCHAR(40));
INSERT INTO signups VALUES (1, 'a@x.in'), (2, 'b@x.in'), (3, 'a@x.in'), (4, 'c@x.in'), (5, 'b@x.in'), (6, 'a@x.in');
--- answer
CREATE TABLE signups (id INT PRIMARY KEY, email VARCHAR(40)); INSERT INTO signups VALUES (1, 'a@x.in'), (2, 'b@x.in'), (3, 'a@x.in'), (4, 'c@x.in'), (5, 'b@x.in'), (6, 'a@x.in'); DELETE a FROM signups a JOIN signups b ON a.email = b.email AND a.id < b.id;
--- hint
Join the table to itself on the email.
--- hint
Delete a row when another one has the same email and a larger id.
```
## Move the stock | medium | shop
```task
Order **10** has been cancelled. In **one transaction**, put its items back into `products.stock` and set the order's status to `'cancelled'`.
--- answer
START TRANSACTION; UPDATE products p JOIN order_items i ON i.product_id = p.id SET p.stock = p.stock + i.qty WHERE i.order_id = 10; UPDATE orders SET status = 'cancelled' WHERE id = 10; COMMIT;
--- hint
UPDATE with a JOIN for the stock, then a second UPDATE.
--- must
start\s+transaction|begin
commit
--- also
INSERT INTO order_items VALUES (10, 8, 3, 180);
```
## Raise with a limit | medium | college
```task
Give every professor in department **1** a **10%** raise, but nobody may end above **150000**. Do it with one UPDATE.
--- answer
UPDATE professors SET salary = LEAST(ROUND(salary * 1.1), 150000) WHERE dept_id = 1;
--- hint
`LEAST(a, b)` gives the smaller one.
--- also
INSERT INTO professors VALUES (9, 'Dr. Top', 1, 149000, NULL);
```
## The right index | medium | rides
```task
Create **one** index named **fit** that suits this query best: `SELECT * FROM rides WHERE status = 'booked' AND city = 'Kochi' AND booked_at > '2025-09-01'`. Put the columns in this order: city, status, and then the range.
--- answer
CREATE INDEX fit ON rides (city, status, booked_at);
--- hint
Equalities first, the range last.
```
