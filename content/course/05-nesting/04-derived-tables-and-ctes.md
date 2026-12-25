---
title: Name your steps with WITH
minutes: 9
blurb: A long query is easier to write, and to trust, in named pieces.
---
A subquery in `FROM` acts as a table. It is a **derived table** and must have an alias.

```sql run
SELECT t.city, t.n
FROM (SELECT city, COUNT(*) AS n FROM students GROUP BY city) AS t
WHERE t.n > 1;
```

With several of these nested inside each other, you have to read from the inside out. A **common table expression**, or CTE, lets you write the steps from top to bottom:

```sql run
WITH averages AS (
  SELECT student_id, AVG(marks) AS average
  FROM enrollments
  GROUP BY student_id
),
strong AS (
  SELECT student_id, average FROM averages WHERE average >= 85
)
SELECT s.name, strong.average
FROM strong
JOIN students s ON s.id = strong.student_id
ORDER BY strong.average DESC;
```

Each name is a small result that later steps can use. It lasts for this one statement only.

You can use a CTE twice, which a derived table cannot do:

```sql run
WITH per_dept AS (
  SELECT dept_id, SUM(salary) AS pay FROM professors GROUP BY dept_id
)
SELECT dept_id, pay
FROM per_dept
WHERE pay > (SELECT AVG(pay) FROM per_dept);
```

```quiz
What is the main reason to use a CTE?
- It is always faster than a subquery
- It makes a long query readable and lets you reuse a step *
- It stores the result for tomorrow
---
Speed is usually the same, because MySQL can merge both kinds into the outer query. To keep a result, make a table.
```

```task
Using a CTE called **totals** (one row per department with its number of students), show the department **name** and **n** for departments with **more than 2** students. Order by name.
--- starter
WITH totals AS (

)
SELECT
--- answer
WITH totals AS (SELECT dept_id, COUNT(*) AS n FROM students GROUP BY dept_id) SELECT d.name, t.n FROM totals t JOIN departments d ON d.id = t.dept_id WHERE t.n > 2 ORDER BY d.name;
--- hint
Inside: `SELECT dept_id, COUNT(*) AS n FROM students GROUP BY dept_id`.
--- hint
Outside: join `totals` to `departments`.
--- must
with\s+totals
```

```recall
What is a CTE?
---
A named result written with WITH before the main query. It exists only for that statement and can be used more than once in it.
```
```recall
What must every derived table have?
---
An alias, or MySQL gives error 1248.
```
