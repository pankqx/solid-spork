---
title: Queries that call themselves
minutes: 10
blurb: For trees, chains and missing dates: WITH RECURSIVE.
---
A mentor has a mentor, who may have a mentor. How many joins do you need? You cannot know. A **recursive CTE** keeps going until nothing new appears.

```sql run
WITH RECURSIVE tree AS (
  SELECT id, name, 0 AS depth
  FROM professors
  WHERE mentor_id IS NULL

  UNION ALL

  SELECT p.id, p.name, tree.depth + 1
  FROM professors p
  JOIN tree ON p.mentor_id = tree.id
)
SELECT CONCAT(REPEAT('    ', depth), name) AS who, depth
FROM tree
ORDER BY depth, name;
```

It has two halves:

1. The **anchor** gives the first rows: those with no mentor.
2. The **recursive part** joins the table to the rows found **in the last round**. It repeats until a round finds nothing.

It can also make rows from nothing, such as a run of dates. That is how you show days with zero orders:

```sql run
WITH RECURSIVE days AS (
  SELECT DATE('2025-08-01') AS d
  UNION ALL
  SELECT d + INTERVAL 1 DAY FROM days WHERE d < '2025-08-07'
)
SELECT days.d, COUNT(e.student_id) AS enrolled
FROM days
LEFT JOIN enrollments e ON e.enrolled_on = days.d
GROUP BY days.d;
```

```predict
There is no WHERE to stop it. What happens?
---
WITH RECURSIVE n AS (
  SELECT 1 AS x
  UNION ALL
  SELECT x + 1 FROM n
)
SELECT * FROM n;
---
- It runs for ever
- MySQL stops it with an error after 1000 rounds *
- It returns one row
---
`cte_max_recursion_depth` is 1000 unless you change it. If your data has a circle (A mentors B, B mentors A), use `UNION` instead of `UNION ALL`, so that repeated rows do not start new rounds.
```

```task
Show **name** and **depth** for everyone under **Dr. Fernandes** (id 3), directly or further down. Dr. Fernandes is depth 0 and is included. Order by depth, then name.
--- starter
WITH RECURSIVE team AS (
  SELECT id, name, 0 AS depth FROM professors WHERE id = 3

)
SELECT name, depth FROM team ORDER BY depth, name;
--- answer
WITH RECURSIVE team AS (SELECT id, name, 0 AS depth FROM professors WHERE id = 3 UNION ALL SELECT p.id, p.name, team.depth + 1 FROM professors p JOIN team ON p.mentor_id = team.id) SELECT name, depth FROM team ORDER BY depth, name;
--- hint
Add `UNION ALL` and a second SELECT that joins `professors` to `team`.
--- hint
The join is `p.mentor_id = team.id`.
```

```recall
What are the two parts of a recursive CTE?
---
The anchor, which gives the first rows, and the recursive part, which uses the rows of the previous round. It stops when a round adds nothing.
```
```recall
How can you list dates that have no data?
---
Generate the dates with a recursive CTE and LEFT JOIN the data to them.
```
