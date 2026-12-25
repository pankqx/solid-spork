---
title: How the optimiser thinks
world: shop
minutes: 9
blurb: SQL says what you want. Something has to decide how.
---
For a join of three tables there are six orders, several ways to read each table and several ways to join. For ten tables, over three million orders. The **optimiser** estimates the **cost** of the promising ones and picks the cheapest.

Cost is mostly a guess at pages read and rows handled. The guess rests on **statistics**:

- how many rows the table has
- the **cardinality** of each index: how many different values
- histograms, if you make them: how the values are spread

```sql run
SHOW INDEX FROM order_items;
EXPLAIN SELECT c.name, p.name
FROM customers c
JOIN orders o ON o.customer_id = c.id
JOIN order_items i ON i.order_id = o.id
JOIN products p ON p.id = i.product_id
WHERE c.id = 1;
```

Read the plan from top to bottom: one customer by key, then their orders through the foreign key's index, then the items, then each product.

## What it does to your query

- **Pushes** conditions down to the tables.
- **Reorders** inner joins, starting from the table that leaves fewest rows.
- Turns `IN (SELECT ...)` into a semi-join.
- Merges views and simple subqueries into the outer query.
- Works out constants: `WHERE 1 = 1 AND x > 2 + 3` becomes `x > 5`.

## When it goes wrong

Its estimates can be far off when columns are related. *City = Kochi* is 1 in 10, *State = Kerala* is 1 in 10, and it guesses that both together are 1 in 100. But everyone in Kochi is in Kerala.

What you can do, in this order: refresh the statistics (`ANALYZE TABLE`), give it a better index, rewrite the query, and only then use a hint such as `FORCE INDEX`. Hints stay in the code long after they stop being right.

```quiz
Yesterday the query was fast. Today, after a big import, it is slow. What do you try first?
- Rewrite it
- ANALYZE TABLE, to refresh the statistics *
- FORCE INDEX
---
The plan may rest on numbers from before the import.
```

```task
Show the plan for finding all **orders** of customer **5**. Which index does it use?
--- starter
EXPLAIN
--- answer
EXPLAIN SELECT * FROM orders WHERE customer_id = 5;
--- hint
`EXPLAIN SELECT * FROM orders WHERE ...`
```

```recall
What does a cost-based optimiser do?
---
It estimates the cost of different plans from statistics about the data, and chooses the cheapest.
```
```recall
What is cardinality in the context of an index?
---
The number of different values. High cardinality means each value picks out few rows, which makes the index useful.
```
```recall
What should you try before an index hint?
---
Refresh statistics with ANALYZE TABLE, improve the index, rewrite the query.
```
