---
title: LEFT JOIN
minutes: 9
blurb: Keep everyone on the left, whether or not they find a partner.
---
A list of all students with their department should include Joel, who has none yet. `LEFT JOIN` keeps every row from the left table and fills the gaps with NULL.

```sql run
SELECT s.name, d.name AS department
FROM students s
LEFT JOIN departments d ON d.id = s.dept_id;
```

`RIGHT JOIN` does the same for the right table. Most people always write `LEFT` and swap the tables, because it reads in one direction.

## Who has nothing?

The NULLs are useful. To find departments with no students, join and keep the ones that found nobody. This is called an **anti-join**.

```sql run
SELECT d.name
FROM departments d
LEFT JOIN students s ON s.dept_id = d.id
WHERE s.id IS NULL;
```

## The trap: ON or WHERE?

```predict
We want every student, with their mark in course 101 if they have one. How many students appear?
---
SELECT s.name, e.marks
FROM students s
LEFT JOIN enrollments e ON e.student_id = s.id
WHERE e.course_id = 101;
---
- 12, one for each student
- 5 *rows
- 19
---
`WHERE` runs after the join. For students without course 101 the right side is NULL, `NULL = 101` is not true, and they vanish. The LEFT JOIN has silently become an INNER JOIN.
```

A condition about the **right** table belongs in `ON`:

```sql run
SELECT s.name, e.marks
FROM students s
LEFT JOIN enrollments e ON e.student_id = s.id AND e.course_id = 101
ORDER BY s.id;
```

Now all twelve are there.

```task
Show every department **name** and its number of students as **students**, including departments with **0**. Order by students, largest first, then by name.
--- starter
SELECT d.name, COUNT(*) AS students
FROM departments d
JOIN students s ON s.dept_id = d.id
GROUP BY d.id
--- answer
SELECT d.name, COUNT(s.id) AS students FROM departments d LEFT JOIN students s ON s.dept_id = d.id GROUP BY d.id ORDER BY students DESC, d.name;
--- hint
Use `LEFT JOIN` so that Philosophy stays.
--- hint
`COUNT(*)` would count Philosophy's one empty row as 1. Count something from the right table: `COUNT(s.id)`.
```

```recall
Where should a condition on the right table of a LEFT JOIN go, and why?
---
In ON. In WHERE it removes the rows with NULLs, which turns the LEFT JOIN into an INNER JOIN.
```
```recall
How do you find rows in A that have no match in B?
---
<code>A LEFT JOIN B ON ... WHERE B.key IS NULL</code>, or <code>WHERE NOT EXISTS (SELECT 1 FROM B ...)</code>.
```
```recall
Why COUNT(s.id) and not COUNT(*) after a LEFT JOIN?
---
A left row with no match still makes one row. COUNT(*) counts it as 1; COUNT(s.id) skips the NULL and gives 0.
```
