---
title: IN and EXISTS
minutes: 10
blurb: Two ways to ask "is there a match over there?"
---
`IN` takes a subquery that returns one column and any number of rows.

```sql run
SELECT name FROM students
WHERE id IN (SELECT student_id FROM enrollments WHERE marks >= 90);
```

`EXISTS` asks only whether the subquery finds **anything**. It usually looks at the row outside:

```sql run
SELECT s.name FROM students s
WHERE EXISTS (
  SELECT 1 FROM enrollments e
  WHERE e.student_id = s.id AND e.marks >= 90
);
```

Both give the same students, each once, however many high marks they have. A plain join would repeat Priya three times. This is called a **semi-join**: you check the other table without bringing in its rows.

## The NOT IN trap

```predict
Philosophy has no students. How many departments does this find?
---
SELECT name FROM departments
WHERE id NOT IN (SELECT dept_id FROM students);
---
- 1, Philosophy
- 0 *rows
- 5
---
Joel's `dept_id` is NULL, so the list is (1, 1, 2, ..., NULL). Is 5 different from every value in the list? From NULL, unknown. So no row is ever true. One missing value breaks the whole query, silently.
```

`NOT EXISTS` does not have this problem:

```sql run
SELECT d.name FROM departments d
WHERE NOT EXISTS (SELECT 1 FROM students s WHERE s.dept_id = d.id);
```

Make it a habit: for "has none", write `NOT EXISTS`.

```task
Show the **title** of every course that **nobody** is enrolled in. Use `NOT EXISTS`.
--- starter
SELECT c.title
FROM courses c
--- answer
SELECT c.title FROM courses c WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id);
--- hint
The subquery looks for enrolments where `e.course_id = c.id`.
--- must
not\s+exists
--- also
INSERT INTO courses VALUES (200, 'New one', 2, 1);
```

```recall
Why is NOT IN with a subquery dangerous?
---
If the subquery returns even one NULL, NOT IN is never true and the query returns nothing. NOT EXISTS is safe.
```
```recall
What is a semi-join?
---
Keeping rows of one table that have at least one match in another, without repeating them or adding columns. IN and EXISTS do this.
```
