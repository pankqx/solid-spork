---
title: SQL
---
```recall
What is the difference between WHERE and HAVING?
---
WHERE filters rows before grouping. HAVING filters groups after it and can use aggregates.
```
```recall
What are the kinds of JOIN?
---
INNER keeps matches. LEFT and RIGHT keep all rows of one side. FULL OUTER keeps all rows of both; MySQL does not have it, so use a LEFT JOIN, UNION, and a RIGHT JOIN. CROSS makes every pair. A self join joins a table to itself.
```
```recall
How would you find the second highest salary?
---
<code>SELECT MAX(salary) FROM emp WHERE salary &lt; (SELECT MAX(salary) FROM emp)</code>, or DENSE_RANK() = 2. Ask how ties should count.
```
```recall
How do you delete duplicate rows but keep one?
---
Join the table to itself on the duplicate columns and delete the row with the smaller id: <code>DELETE a FROM t a JOIN t b ON a.email = b.email AND a.id &lt; b.id</code>. Then add a UNIQUE constraint so it cannot happen again.
```
```recall
What is the difference between RANK, DENSE_RANK and ROW_NUMBER?
---
For ties, RANK repeats and then skips, DENSE_RANK repeats without skipping, ROW_NUMBER never repeats.
```
```recall
EXISTS or IN: when does the choice matter?
---
MySQL usually plans both as a semi-join. It matters for the negative form: NOT IN returns nothing if the subquery has a NULL. NOT EXISTS is safe.
```
```recall
What is a view? Can you update one?
---
A stored query. Simple views on one table can be updated. Views with GROUP BY, DISTINCT, aggregates or UNION cannot.
```
```recall
What is the difference between UNION and UNION ALL?
---
UNION removes duplicates, which costs a comparison of all rows. UNION ALL keeps everything and is faster.
```
```recall
What does COUNT(*) count that COUNT(column) does not?
---
Rows where that column is NULL.
```
