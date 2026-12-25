---
title: Decisions with CASE
minutes: 7
blurb: SQL's way of saying if, else if, else.
---
`CASE` looks at conditions from top to bottom and stops at the first true one.

```sql run
SELECT name, cgpa,
  CASE
    WHEN cgpa >= 9 THEN 'outstanding'
    WHEN cgpa >= 8 THEN 'very good'
    WHEN cgpa >= 7 THEN 'good'
    WHEN cgpa IS NULL THEN 'no result yet'
    ELSE 'needs help'
  END AS remark
FROM students
ORDER BY cgpa DESC;
```

```predict
What happens to Asha, with 8.90, if the first two lines swap places?
---
SELECT name,
  CASE
    WHEN cgpa >= 8 THEN 'very good'
    WHEN cgpa >= 9 THEN 'outstanding'
    ELSE 'other'
  END AS remark
FROM students WHERE name IN ('Asha Rao', 'Priya Menon');
---
- Priya, with 9.50, becomes "very good" too *
- Asha becomes "outstanding"
- MySQL reports an error
---
9.5 is also at least 8, so the first line catches it and the second is never reached. Put the narrowest test first.
```

A shorter form compares one value with several:

```sql run
SELECT title, CASE dept_id WHEN 1 THEN 'Computing' WHEN 2 THEN 'Maths' ELSE 'Other' END AS area
FROM courses;
```

`CASE` is an expression, so it can go nearly anywhere a value can, even inside `ORDER BY`. This lists Maths courses first, then Computing, then the rest:

```sql run
SELECT title, dept_id FROM courses
ORDER BY CASE dept_id WHEN 2 THEN 1 WHEN 1 THEN 2 ELSE 3 END, title;
```

```task
For every enrolment show **student_id**, **course_id** and a column **result**: `'pass'` when marks are 40 or more, `'fail'` when below 40, and `'pending'` when there are no marks yet.
--- starter
SELECT student_id, course_id,
  CASE

  END AS result
FROM enrollments;
--- answer
SELECT student_id, course_id, CASE WHEN marks >= 40 THEN 'pass' WHEN marks < 40 THEN 'fail' ELSE 'pending' END AS result FROM enrollments;
--- hint
Each line is `WHEN condition THEN value`.
--- hint
If you use `ELSE 'fail'`, the missing marks become fails. Handle NULL on its own.
```

```recall
Which WHEN wins if several are true?
---
The first one from the top. CASE stops there.
```
```recall
What does CASE return when nothing matches and there is no ELSE?
---
NULL.
```
