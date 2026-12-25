---
title: What aggregates do with NULL
minutes: 7
blurb: They skip it. That is usually right, and sometimes very wrong.
---
`COUNT(*)` counts rows. `COUNT(marks)` counts the marks that exist.

```sql run
SELECT COUNT(*), COUNT(marks), COUNT(DISTINCT course_id)
FROM enrollments;
```

19 enrolments, 17 with marks, 7 courses... or is it? Look at the result and check: one course has no students at all.

`SUM`, `AVG`, `MIN` and `MAX` also skip NULL. So an average is taken over the values that exist, not over all the rows.

```predict
Ravi has 64 in Databases and no mark yet in Operating Systems. What is his average?
---
SELECT AVG(marks) FROM enrollments WHERE student_id = 2;
---
- 32.0000
- 64.0000 *value
- NULL
---
The missing mark is left out, so it is 64 divided by 1. If a missing mark should count as zero, say so: `AVG(COALESCE(marks, 0))` gives 32.
```

Neither is wrong. They answer different questions. The mistake is not noticing which one you asked.

```trap
`SUM` of no rows is **NULL**, not 0. `COUNT` of no rows is 0. In a program, write `COALESCE(SUM(x), 0)` or a total can come out empty.
```

```sql run
SELECT SUM(marks), COUNT(marks), COALESCE(SUM(marks), 0)
FROM enrollments WHERE student_id = 10;
```

```task
In one row, show how many students there are (**total**), how many have a cgpa (**graded**), and how many do not (**waiting**).
--- starter
SELECT
FROM students;
--- answer
SELECT COUNT(*) AS total, COUNT(cgpa) AS graded, COUNT(*) - COUNT(cgpa) AS waiting FROM students;
--- hint
Rows without a value are `COUNT(*)` minus `COUNT(column)`.
```

```recall
What is the difference between COUNT(*) and COUNT(x)?
---
COUNT(*) counts rows. COUNT(x) counts rows where x is not NULL.
```
```recall
What do SUM and COUNT return when there are no rows?
---
SUM returns NULL, COUNT returns 0.
```
