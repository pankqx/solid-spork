---
title: Window functions
minutes: 10
blurb: An aggregate that does not squash your rows. Many people call this the moment SQL clicked.
---
`GROUP BY` turns six professors into four lines. But what if you want every professor **and** the average of their department on the same line?

```sql run
SELECT name, dept_id, salary,
  AVG(salary) OVER (PARTITION BY dept_id) AS dept_average
FROM professors;
```

`OVER` makes it a **window function**. Each row looks through a window at some of the other rows, does its sum, and stays where it is. `PARTITION BY` says which rows it can see: here, those in the same department. `OVER ()` with nothing inside means all of them.

```predict
Six professors go in. How many rows come out?
---
SELECT name, SUM(salary) OVER () FROM professors;
---
- 1
- 6 *rows
- 4
---
Window functions never change the number of rows. That is the whole difference from GROUP BY.
```

Now shares and differences are easy:

```sql run
SELECT name, salary,
  ROUND(100 * salary / SUM(salary) OVER (), 1) AS percent
FROM professors
ORDER BY percent DESC;
```

They are worked out after `HAVING` and before `ORDER BY`. So you can sort by them, but not filter by them in `WHERE`. Wrap the query to do that:

```sql run
SELECT * FROM (
  SELECT name, salary, AVG(salary) OVER () AS average FROM professors
) t
WHERE salary > average;
```

```task
Show **student_id**, **course_id**, **marks**, and the best mark in that course as **best**, for every enrolment that has marks. Order by `course_id`, then `student_id`.
--- starter
SELECT student_id, course_id, marks
FROM enrollments
WHERE marks IS NOT NULL
ORDER BY course_id, student_id;
--- answer
SELECT student_id, course_id, marks, MAX(marks) OVER (PARTITION BY course_id) AS best FROM enrollments WHERE marks IS NOT NULL ORDER BY course_id, student_id;
--- hint
`MAX(marks) OVER (PARTITION BY ...)`.
--- must
over
```

```recall
How does a window function differ from GROUP BY?
---
It works over a set of related rows but keeps every row. GROUP BY returns one row per group.
```
```recall
Why can a window function not be used in WHERE?
---
It is worked out after WHERE, GROUP BY and HAVING. Put the query in a subquery or CTE and filter outside.
```
