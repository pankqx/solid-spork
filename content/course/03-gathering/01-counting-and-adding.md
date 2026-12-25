---
title: Counting and adding
minutes: 7
blurb: Five functions that swallow a whole column and give back one value.
---
An **aggregate function** takes many rows and returns one value.

```sql run
SELECT COUNT(*), SUM(salary), AVG(salary), MIN(salary), MAX(salary)
FROM professors;
```

Open **Step by step**. All six rows go in, and one row comes out.

`WHERE` still runs first, so you can choose which rows get counted:

```sql run
SELECT COUNT(*) AS computing, AVG(salary) AS average
FROM professors
WHERE dept_id = 1;
```

```predict
Can you ask for the highest salary and the name beside it like this?
---
SELECT name, MAX(salary) FROM professors;
---
- Yes, it shows Dr. Lakshmi
- It shows six rows
- No, MySQL refuses *
---
`MAX(salary)` squeezes six rows into one. Which of the six names should stand beside it? MySQL will not guess. To find who earns the most, sort and take the first: `ORDER BY salary DESC LIMIT 1`.
```

```task
How many enrolments have marks of **90 or more**? Name the column **toppers**.
--- starter
SELECT
FROM enrollments
--- answer
SELECT COUNT(*) AS toppers FROM enrollments WHERE marks >= 90;
--- hint
Filter first with `WHERE`, then `COUNT(*)`.
--- also
INSERT INTO enrollments VALUES (12, 101, 90, '2025-08-09');
```

```real
Older MySQL versions, before 5.7, allowed the query with the name and quietly showed a random one. You will still meet old code that depends on it.
```

```recall
What does an aggregate function do?
---
It takes the values of many rows and returns one: COUNT, SUM, AVG, MIN, MAX.
```
```recall
How do you find the row with the highest salary, with its name?
---
<code>ORDER BY salary DESC LIMIT 1</code>, or <code>WHERE salary = (SELECT MAX(salary) FROM professors)</code> if ties should all be shown.
```
