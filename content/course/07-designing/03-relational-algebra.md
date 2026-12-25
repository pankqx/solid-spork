---
title: Relational algebra
minutes: 10
blurb: The small set of operations under every SQL query. Exam favourite, and the optimiser's own language.
---
In 1970 Edgar Codd described tables as mathematical **relations**: sets of rows. A handful of operations, each taking relations and giving back a relation, can express almost any question.

| Symbol | Name | In SQL |
|---|---|---|
| σ | Selection: keep some rows | `WHERE` |
| π | Projection: keep some columns | `SELECT DISTINCT` |
| ⋈ | Join | `JOIN ... ON` |
| × | Cartesian product | `CROSS JOIN` |
| ∪ | Union | `UNION` |
| − | Difference | `EXCEPT` |
| ∩ | Intersection | `INTERSECT` |
| ρ | Rename | `AS` |
| ÷ | Division: "for all" | no single word |
| γ | Grouping (an extension) | `GROUP BY` |

"Names of students from Pune" is π<sub>name</sub>(σ<sub>city = 'Pune'</sub>(students)). Read it from the inside out.

The basic ones are σ, π, ×, ∪, − and ρ. The rest can be built from them: a join is a product followed by a selection.

```quiz
Why does π match `SELECT DISTINCT` and not plain `SELECT`?
- Relations are sets, and a set has no repeats *
- DISTINCT is faster
- π also sorts the rows
---
SQL tables are really **bags** (multisets): they may hold the same row twice. Pure relational algebra does not allow it.
```

## Division: the "for all" question

*Which students take **every** course of department 1?* SQL has no word for this. Turn it around with a double negative: students for whom **there is no** department 1 course that they **do not** take.

```sql run
SELECT s.name
FROM students s
WHERE NOT EXISTS (
  SELECT 1 FROM courses c
  WHERE c.dept_id = 1
    AND NOT EXISTS (
      SELECT 1 FROM enrollments e
      WHERE e.student_id = s.id AND e.course_id = c.id
    )
);
```

Or count, which many people find easier:

```sql run
SELECT s.name
FROM students s
JOIN enrollments e ON e.student_id = s.id
JOIN courses c ON c.id = e.course_id AND c.dept_id = 1
GROUP BY s.id
HAVING COUNT(*) = (SELECT COUNT(*) FROM courses WHERE dept_id = 1);
```

## Why the optimiser cares

The rules of algebra let MySQL rearrange your query without changing the answer. The most useful one is **push selections down**: σ before ⋈. Filtering first means joining fewer rows. That is why it does not matter in which order you list your joins and conditions. The server rewrites them.

```quiz
Which plan is cheaper when 10 of 100000 orders are from today?
- Join all orders to customers, then keep today's
- Keep today's orders, then join those 10 to customers *
---
σ<sub>today</sub>(orders ⋈ customers) equals σ<sub>today</sub>(orders) ⋈ customers. Same rows out, far less work.
```

```task
Find the **name** of every student who takes **all** the courses of department **2**.
--- starter
SELECT s.name
FROM students s
--- answer
SELECT s.name FROM students s JOIN enrollments e ON e.student_id = s.id JOIN courses c ON c.id = e.course_id AND c.dept_id = 2 GROUP BY s.id HAVING COUNT(*) = (SELECT COUNT(*) FROM courses WHERE dept_id = 2);
--- hint
Use either pattern from above with `dept_id = 2`.
--- also
INSERT INTO enrollments VALUES (1, 104, 60, '2025-08-09');
```

```recall
Match σ, π, ⋈ and − with SQL.
---
σ is WHERE, π is SELECT DISTINCT, ⋈ is JOIN, − is EXCEPT.
```
```recall
What question does division answer, and how do you write it in SQL?
---
"Which A are linked to every B?" Use a double NOT EXISTS, or count the matches and compare with the total.
```
```recall
What does "push selections down" mean?
---
Filter each table as early as possible, before joining, so that later steps handle fewer rows. The answer stays the same.
```
