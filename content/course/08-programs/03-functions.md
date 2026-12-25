---
title: Functions of your own
world: shop
minutes: 7
blurb: A function returns one value, so you can use it inside a query.
---
```sql run
DELIMITER //
CREATE FUNCTION with_gst(amount DECIMAL(10,2), rate INT)
RETURNS DECIMAL(10,2)
DETERMINISTIC
BEGIN
  RETURN ROUND(amount * (1 + rate / 100), 2);
END //
DELIMITER ;

SELECT name, price, with_gst(price, 18) AS with_tax
FROM products
WHERE category = 'kitchen';
```

`DETERMINISTIC` promises that the same input always gives the same output. MySQL asks for it when binary logging is on, because the function may run again on a replica.

| | Procedure | Function |
|---|---|---|
| Run with | `CALL p()` | inside any expression |
| Gives back | any number of results and OUT values | exactly one value |
| Can use transactions | yes | no |

```predict
How many times does the function run?
---
DELIMITER //
CREATE FUNCTION twice(x INT) RETURNS INT DETERMINISTIC
BEGIN
  RETURN x * 2;
END //
DELIMITER ;
SELECT twice(stock) FROM products;
---
- Once
- Once for every row *
- Never, functions cannot be used in SELECT
---
Ten rows, ten calls. If the function runs a query inside, that is ten hidden queries. This is the usual reason a harmless-looking SELECT is slow.
```

```task
Write a function **shipping(total)** that takes a `DECIMAL(10,2)` and returns an `INT`: **0** when the total is **1000 or more**, otherwise **60**. Then show **order_id** and the shipping for each order as **ship**, using the sum of `qty * price` from `order_items`. Order by `order_id`.
--- starter
DELIMITER //
CREATE FUNCTION shipping(total DECIMAL(10,2)) RETURNS INT DETERMINISTIC
BEGIN

END //
DELIMITER ;

SELECT order_id
FROM order_items
GROUP BY order_id
ORDER BY order_id;
--- answer
DELIMITER //
CREATE FUNCTION shipping(total DECIMAL(10,2)) RETURNS INT DETERMINISTIC
BEGIN
  RETURN IF(total >= 1000, 0, 60);
END //
DELIMITER ;
SELECT order_id, shipping(SUM(qty * price)) AS ship FROM order_items GROUP BY order_id ORDER BY order_id;
--- hint
`RETURN IF(total >= 1000, 0, 60);`
--- hint
In the query: `shipping(SUM(qty * price)) AS ship`.
```

```recall
Name two differences between a stored function and a procedure.
---
A function returns exactly one value and is used inside expressions; a procedure is run with CALL and can return several result sets. A function cannot commit or roll back.
```
```recall
Why can a function in SELECT make a query slow?
---
It runs once for every row, and any query inside it runs that many times too.
```
