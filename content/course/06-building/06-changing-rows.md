---
title: Changing and removing rows, safely
world: shop
minutes: 9
blurb: The two statements that have ended careers, and the habits that prevent it.
---
```sql run
UPDATE products
SET price = price * 1.10
WHERE category = 'stationery';
SELECT name, price FROM products WHERE category = 'stationery';
```

The right side uses the old value of the row. `DELETE` has the same shape:

```sql run
DELETE FROM order_items WHERE order_id = 12;
```

Now the danger. Without `WHERE`, both touch **every** row.

```predict
How many products are left with stock?
---
UPDATE products SET stock = 0;
SELECT COUNT(*) FROM products WHERE stock > 0;
---
- 9
- 0 *value
- MySQL asks if you are sure
---
There is no question and no undo button. MySQL trusts you.
```

## Four habits

1. **Write it as a SELECT first.** Check the rows, then change `SELECT *` to `DELETE`.
2. **Use a transaction**, so you can look before you commit:

```sql run
START TRANSACTION;
UPDATE products SET stock = 0;
SELECT name, stock FROM products;
ROLLBACK;
SELECT SUM(stock) FROM products;
```

3. **Read the count.** `Rows matched: 4812` when you expected 1 is your last warning.
4. **Turn on safe updates** in the client with `SET sql_safe_updates = 1` on a real server. It refuses changes that have no key in the WHERE.

You can update through a join, too:

```sql run
UPDATE products p
JOIN order_items i ON i.product_id = p.id
SET p.stock = p.stock + i.qty
WHERE i.order_id = 4;
SELECT id, name, stock FROM products WHERE id = 6;
```

## DELETE, TRUNCATE or DROP?

| | Removes | Can use WHERE | Can roll back | Resets AUTO_INCREMENT |
|---|---|---|---|---|
| `DELETE` | chosen rows | yes | yes | no |
| `TRUNCATE` | all rows | no | no | yes |
| `DROP` | the table itself | no | no | gone |

```task
Put every product in the **kitchen** category on sale: take **20% off** the price, but only for those with **stock above 5**.
--- starter
UPDATE products
--- answer
UPDATE products SET price = price * 0.8 WHERE category = 'kitchen' AND stock > 5;
--- hint
20% off is `price * 0.8`.
```

```recall
Name three habits that make UPDATE and DELETE safer.
---
Run the WHERE as a SELECT first, work inside a transaction and check before COMMIT, read the number of rows matched, use safe-updates mode. Any three.
```
```recall
DELETE, TRUNCATE, DROP: which can be rolled back in MySQL?
---
Only DELETE. TRUNCATE and DROP are DDL and commit at once.
```
