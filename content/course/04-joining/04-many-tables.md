---
title: Three tables and more
world: shop
minutes: 9
blurb: A long join is just short joins, one after another.
---
We are in a shop now. An order belongs to a customer, and has items, and each item is a product.

`customers` ← `orders` ← `order_items` → `products`

To say who bought what, walk along the chain. Each `JOIN` adds one table to what you already have.

```sql run
SELECT c.name, o.ordered_on, p.name AS product, i.qty
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items i ON i.order_id = o.id
JOIN products p ON p.id = i.product_id
WHERE c.city = 'Bengaluru'
ORDER BY o.ordered_on, product;
```

Go through it **step by step** and watch the rows get wider and more numerous. After joining `order_items`, an order with two products is two rows.

Add grouping and you have a sales report:

```sql run
SELECT p.category, SUM(i.qty) AS units, SUM(i.qty * i.price) AS money
FROM order_items i
JOIN products p ON p.id = i.product_id
GROUP BY p.category
ORDER BY money DESC;
```

```note
`order_items` has its own `price`. That is not a repeated fact. It is the price **on the day of the order**. If the shop raises its prices, old bills must not change.
```

```task
For each customer who has ordered, show **name** and the total they spent as **spent**, ignoring **cancelled** orders. Largest first.
--- starter
SELECT c.name
FROM customers c
JOIN orders o ON o.customer_id = c.id
--- answer
SELECT c.name, SUM(i.qty * i.price) AS spent FROM customers c JOIN orders o ON o.customer_id = c.id JOIN order_items i ON i.order_id = o.id WHERE o.status <> 'cancelled' GROUP BY c.id ORDER BY spent DESC;
--- hint
The money is in `order_items`: `SUM(i.qty * i.price)`.
--- hint
Group by `c.id`. Two customers could share a name.
--- also
INSERT INTO customers (name, city, signed_up) VALUES ('Nisha', 'Pune', '2025-06-01'); INSERT INTO orders (customer_id, ordered_on) VALUES (LAST_INSERT_ID(), '2025-06-10'); INSERT INTO order_items VALUES (LAST_INSERT_ID(), 1, 1, 320);
```

```recall
Why group by the customer's id and not the name?
---
Two customers can have the same name, and grouping by name would add their totals together.
```
```recall
Why does order_items keep its own copy of the price?
---
It is the price at the time of sale. The product's price can change later, but an old bill must not.
```
