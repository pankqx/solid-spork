---
title: Filter the groups
minutes: 8
blurb: WHERE filters rows before they are grouped. HAVING filters groups after.
---
Which cities have more than one student? The count does not exist until the groups do, and `WHERE` runs before that.

```sql run error
SELECT city, COUNT(*) FROM students WHERE COUNT(*) > 1 GROUP BY city;
```

`HAVING` runs after grouping:

```sql run
SELECT city, COUNT(*) AS n
FROM students
GROUP BY city
HAVING COUNT(*) > 1;
```

Use both together when you need both:

```sql run
SELECT student_id, AVG(marks) AS average
FROM enrollments
WHERE course_id <> 105
GROUP BY student_id
HAVING COUNT(*) >= 2 AND AVG(marks) > 80
ORDER BY average DESC;
```

Read it as a sentence: ignoring course 105, for each student with at least two courses and an average above 80, show the average.

```predict
These two queries give the same answer. Which does less work on a big table?
---
SELECT dept_id, COUNT(*) FROM students WHERE dept_id IN (1, 2) GROUP BY dept_id;
---
- This one, with the condition in WHERE *
- The same condition moved to HAVING
- No difference
---
`WHERE` throws rows away before any grouping, and can use an index. `HAVING` would group everything first and then throw whole groups away. Rule: if it is about a row, use WHERE; if it is about a group, use HAVING.
```

```task
Show the **course_id** and average mark as **average** for courses where the average is **below 80** and at least **two** marks have been given. Order by `course_id`.
--- starter
SELECT course_id, AVG(marks) AS average
FROM enrollments
GROUP BY course_id
--- answer
SELECT course_id, AVG(marks) AS average FROM enrollments GROUP BY course_id HAVING AVG(marks) < 80 AND COUNT(marks) >= 2 ORDER BY course_id;
--- hint
"Marks have been given" is `COUNT(marks)`, not `COUNT(*)`.
```

```recall
WHERE or HAVING: what is the difference?
---
WHERE tests single rows before grouping. HAVING tests whole groups after grouping, so it can use aggregates.
```
```recall
Why put a row condition in WHERE even when HAVING would work?
---
Fewer rows reach the grouping, and WHERE can use an index. HAVING filters only after all the grouping work is done.
```
