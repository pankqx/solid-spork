---
title: Several totals from one pass
minutes: 8
blurb: A CASE inside a SUM is one of the most useful tricks in SQL.
---
How many passed, failed and are waiting, all on one line? Put a condition **inside** the aggregate.

```sql run
SELECT course_id,
  SUM(CASE WHEN marks >= 40 THEN 1 ELSE 0 END) AS passed,
  SUM(CASE WHEN marks < 40 THEN 1 ELSE 0 END)  AS failed,
  SUM(CASE WHEN marks IS NULL THEN 1 ELSE 0 END) AS waiting
FROM enrollments
GROUP BY course_id;
```

Each `CASE` turns a row into 1 or 0, and `SUM` adds them up. This turns rows into columns, which people call a **pivot**.

MySQL has a shortcut. A comparison is already 1 or 0, so you can add it directly. `AVG` of it is a share.

```sql run
SELECT COUNT(*) AS n,
  SUM(cgpa >= 8) AS strong,
  ROUND(100 * AVG(cgpa >= 8), 1) AS percent_of_graded
FROM students;
```

```predict
Five of the ten graded students are at 8 or more, so this gives 0.5. There are twelve students. Why "percent of graded" and not "percent of all"?
---
SELECT AVG(cgpa >= 8) FROM students;
---
- Students without a cgpa give NULL, and AVG skips NULL *
- AVG always divides by 100
- It is percent of all students
---
`NULL >= 8` is NULL, so those rows are not in the average at all. Same rule as before, hidden one level deeper.
```

```task
One row per department in `professors`: **dept_id**, the number earning **100000 or more** as **high**, and the number earning less as **low**. Order by `dept_id`.
--- starter
SELECT dept_id
FROM professors
--- answer
SELECT dept_id, SUM(CASE WHEN salary >= 100000 THEN 1 ELSE 0 END) AS high, SUM(CASE WHEN salary < 100000 THEN 1 ELSE 0 END) AS low FROM professors GROUP BY dept_id ORDER BY dept_id;
--- hint
Two `SUM(CASE ...)` columns and one `GROUP BY`.
```

```recall
How do you count only some rows inside a group?
---
<code>SUM(CASE WHEN condition THEN 1 ELSE 0 END)</code>, or in MySQL <code>SUM(condition)</code>.
```
```recall
What is a pivot?
---
Turning values that sit in rows into columns, usually with one SUM(CASE ...) for each new column.
```
