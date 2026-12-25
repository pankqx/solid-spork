---
title: INNER JOIN
minutes: 9
blurb: For every row on the left, find the rows on the right that match.
---
`JOIN` puts two tables side by side. `ON` says which rows belong together.

```sql run
SELECT students.name, departments.name AS department
FROM students
JOIN departments ON departments.id = students.dept_id;
```

Open **Step by step**. Each student looks up the department with the matching id, and the pair becomes one wide row.

Typing table names over and over is tiring, so give them short aliases:

```sql run
SELECT s.name, d.name AS department, d.building
FROM students s
JOIN departments d ON d.id = s.dept_id
WHERE d.building = 'Kaveri';
```

```predict
There are 12 students. Joel has no department. How many rows?
---
SELECT s.name, d.name FROM students s JOIN departments d ON d.id = s.dept_id;
---
- 12
- 11 *rows
- 13
---
An inner join keeps only rows that find a partner. Joel's `dept_id` is NULL, which equals nothing, so he drops out. So does the Philosophy department, which has no students.
```

`JOIN` and `INNER JOIN` are the same thing. You may also meet the old style, with a comma and the condition in `WHERE`. It works, but forget the condition and you get every possible pair:

```sql run
SELECT COUNT(*) FROM students, departments;
```

12 × 5 = 60. That is a **cross join**, or Cartesian product.

```task
Show each course **title** with the name of its department as **department**, only for courses with **4 credits**, ordered by title.
--- starter
SELECT c.title
FROM courses c
--- answer
SELECT c.title, d.name AS department FROM courses c JOIN departments d ON d.id = c.dept_id WHERE c.credits = 4 ORDER BY c.title;
--- hint
The link is `d.id = c.dept_id`.
```

```recall
What does an INNER JOIN leave out?
---
Every row, on either side, that has no match on the other, including rows whose key is NULL.
```
```recall
What is a cross join, and how do you make one by accident?
---
Every row of one table paired with every row of the other. Listing two tables without a join condition does it.
```
