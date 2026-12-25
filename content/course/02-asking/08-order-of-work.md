---
title: The order a query really runs in
minutes: 8
blurb: Written top to bottom, but not worked out that way. Learn this and half of all SQL errors explain themselves.
---
You write a query in one order. MySQL works it out in another.

| You write | It runs |
|---|---|
| 5. `SELECT` | 1. `FROM` and `JOIN`: gather the rows |
| 1. `FROM` | 2. `WHERE`: drop rows |
| 2. `WHERE` | 3. `GROUP BY`: make groups |
| 3. `GROUP BY` | 4. `HAVING`: drop groups |
| 4. `HAVING` | 5. `SELECT`: work out the columns |
| 6. `ORDER BY` | 6. `ORDER BY`: sort |
| 7. `LIMIT` | 7. `LIMIT`: cut |

You will meet grouping in the next level. Look now at the gap between `WHERE` (step 2) and `SELECT` (step 5).

```predict
`yearly` is created in SELECT. Can WHERE use it?
---
SELECT name, salary * 12 AS yearly
FROM professors
WHERE yearly > 1300000;
---
- Yes, it works
- No, MySQL says the column is unknown *
---
WHERE runs before SELECT, so `yearly` does not exist yet. Repeat the expression: `WHERE salary * 12 > 1300000`.
```

`ORDER BY` runs after `SELECT`, so it can use the alias happily:

```sql run
SELECT name, salary * 12 AS yearly
FROM professors
WHERE salary * 12 > 1300000
ORDER BY yearly DESC;
```

Press **Step by step** and match each stair with the table above.

```note
This is the order of **meaning**. The server may take shortcuts, as long as the answer is what this order would give. You will see those shortcuts in level 9.
```

```task
Fix this query so that it runs. Keep the column name **half**.
--- starter
SELECT name, marks_total / 2 AS half
FROM (SELECT 'Asha' AS name, 90 AS marks_total UNION SELECT 'Ravi', 60) t
WHERE half > 40;
--- answer
SELECT name, marks_total / 2 AS half FROM (SELECT 'Asha' AS name, 90 AS marks_total UNION SELECT 'Ravi', 60) t WHERE marks_total / 2 > 40;
--- hint
WHERE cannot see `half`. What is `half` made of?
```

```recall
In what order does a SELECT query logically run?
---
FROM and JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.
```
```recall
Why can ORDER BY use a column alias when WHERE cannot?
---
Aliases are created in SELECT. ORDER BY runs after SELECT; WHERE runs before it.
```
