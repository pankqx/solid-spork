---
title: Stacking results: UNION and friends
minutes: 7
blurb: Joins put tables side by side. Set operations put them on top of each other.
---
`UNION` stacks two results with the same number of columns and drops repeats. `UNION ALL` keeps everything.

```sql run
SELECT name, 'student' AS kind FROM students WHERE dept_id = 1
UNION ALL
SELECT name, 'professor' FROM professors WHERE dept_id = 1
ORDER BY name;
```

The column names come from the first part. One `ORDER BY` at the very end sorts the whole thing.

```predict
Department 1 has students and professors. How many rows?
---
SELECT dept_id FROM students WHERE dept_id = 1
UNION
SELECT dept_id FROM professors WHERE dept_id = 1;
---
- 1 *rows
- 8
- 2
---
All the rows are the same, the number 1, and UNION removes repeats across **and within** both parts. To remove repeats MySQL must compare everything, so use `UNION ALL` when you know there are none, or when you want them.
```

MySQL 8.0.31 added two more:

```sql run
SELECT dept_id FROM students WHERE dept_id IS NOT NULL
INTERSECT
SELECT dept_id FROM professors;
```

```sql run
SELECT id FROM departments
EXCEPT
SELECT dept_id FROM students;
```

`INTERSECT` keeps what is in both. `EXCEPT` keeps what is in the first and not in the second.

```task
Make one list of every **city** that appears in `students` and every **building** that appears in `departments`, without repeats and without NULLs, in a column called **place**, sorted by place.
--- starter
SELECT city AS place FROM students
--- answer
SELECT city AS place FROM students WHERE city IS NOT NULL UNION SELECT building FROM departments WHERE building IS NOT NULL ORDER BY place;
--- hint
Filter the NULLs out in each part, then `UNION`.
```

```recall
UNION or UNION ALL: what is the difference, and which is faster?
---
UNION removes duplicate rows, UNION ALL keeps them. UNION ALL is faster because it does not have to compare rows.
```
```recall
What do INTERSECT and EXCEPT return?
---
INTERSECT: rows present in both results. EXCEPT: rows of the first that are not in the second.
```
