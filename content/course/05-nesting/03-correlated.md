---
title: Subqueries that look outside
minutes: 9
blurb: A correlated subquery is asked again for every row of the outer query.
---
Who is the best paid in **each** department? The answer depends on which department you are standing in.

```sql run
SELECT p.name, p.dept_id, p.salary
FROM professors p
WHERE p.salary = (
  SELECT MAX(q.salary)
  FROM professors q
  WHERE q.dept_id = p.dept_id
);
```

The inner query mentions `p.dept_id`, which belongs to the outer one. So for each `p`, it is worked out afresh. That is a **correlated subquery**.

It works in `SELECT` too:

```sql run
SELECT s.name,
  (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = s.id) AS courses
FROM students s;
```

```predict
Students with no enrolments: what appears in the courses column?
---
SELECT s.name, (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = s.id) AS courses
FROM students s WHERE s.id = 10;
---
- 0 *
- NULL
- The student is left out
---
`COUNT` of nothing is 0, and nothing here filters the outer rows. It behaves like a LEFT JOIN with a count.
```

Correlated subqueries are easy to read and can be slow: a thousand outer rows can mean a thousand inner searches. With an index on the inner column, each is quick. MySQL also rewrites many of them into joins by itself.

```task
Show **student_id**, **course_id** and **marks** for every enrolment where the mark is **higher than the average of that same course**. Order by `course_id`, then `student_id`.
--- starter
SELECT e.student_id, e.course_id, e.marks
FROM enrollments e
--- answer
SELECT e.student_id, e.course_id, e.marks FROM enrollments e WHERE e.marks > (SELECT AVG(x.marks) FROM enrollments x WHERE x.course_id = e.course_id) ORDER BY e.course_id, e.student_id;
--- hint
Give the inner copy of `enrollments` another alias, such as `x`.
--- hint
The inner WHERE is `x.course_id = e.course_id`.
```

```recall
What makes a subquery correlated?
---
It uses a column from the outer query, so its result can differ for each outer row.
```
```recall
What makes correlated subqueries fast enough?
---
An index on the column compared inside, so each repeat is a quick lookup. Otherwise rewrite it as a join with a grouped subquery or a window function.
```
