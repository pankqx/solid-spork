---
title: A query as a value
minutes: 8
blurb: Put brackets around a query that returns one value, and use it like a number.
---
Who is above the average? You need the average first. Instead of running two queries, put one inside the other.

```sql run
SELECT name, cgpa
FROM students
WHERE cgpa > (SELECT AVG(cgpa) FROM students)
ORDER BY cgpa DESC;
```

The inner query runs once and gives one value. This is a **scalar subquery**. It can go anywhere a value can, including `SELECT`:

```sql run
SELECT name, salary,
  salary - (SELECT AVG(salary) FROM professors) AS difference
FROM professors;
```

```predict
What does this do?
---
SELECT name FROM students
WHERE dept_id = (SELECT id FROM departments WHERE building = 'Kaveri');
---
- Shows students of both Kaveri departments
- Fails: the subquery returns more than one row *
- Shows no rows
---
Two departments are in Kaveri. After `=` there is room for one value. When there may be several, use `IN`, which is the next step.
```

```trap
If a scalar subquery finds **no** rows, it gives NULL, and the outer condition is never true. No error, just an empty result.
```

```task
Show **name** and **salary** of the professors who earn the **highest salary in the college**. If several tie, show them all.
--- starter
SELECT name, salary
FROM professors
--- answer
SELECT name, salary FROM professors WHERE salary = (SELECT MAX(salary) FROM professors);
--- hint
Compare `salary` with a subquery that finds the maximum.
--- must
select[\s\S]*select
--- also
INSERT INTO professors VALUES (30, 'Tie', 2, 145000, NULL);
--- why
`ORDER BY salary DESC LIMIT 1` would have lost one of the two in a tie.
```

```recall
What is a scalar subquery?
---
A query in brackets that returns one row and one column, used as a single value. No rows gives NULL; more than one row is an error.
```
```recall
How do you show all rows that share the maximum value?
---
<code>WHERE x = (SELECT MAX(x) FROM t)</code>.
```
