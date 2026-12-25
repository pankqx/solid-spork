---
title: Subtotals with ROLLUP
minutes: 7
blurb: Ask for the groups, the subtotals and the grand total in one go.
---
A report often needs a line for each group, a line for each larger group, and a total at the bottom.

```sql run
SELECT dept_id, COUNT(*) AS people, SUM(salary) AS pay
FROM professors
GROUP BY dept_id WITH ROLLUP;
```

The last row has NULL for `dept_id`. It is the total of everything.

With two columns you get a subtotal every time the first one changes:

```sql run
SELECT dept_id, YEAR(joined) AS year, COUNT(*) AS n
FROM students
WHERE dept_id IS NOT NULL
GROUP BY dept_id, YEAR(joined) WITH ROLLUP;
```

There is a snag. If the data has real NULLs, how do you tell them from a total? `GROUPING(column)` is 1 on a rolled-up line and 0 on a normal one.

```sql run
SELECT
  IF(GROUPING(dept_id), 'ALL', COALESCE(dept_id, 'none')) AS dept,
  COUNT(*) AS n
FROM students
GROUP BY dept_id WITH ROLLUP;
```

```quiz
You group by `year, month, day WITH ROLLUP`. Which subtotal do you **not** get?
- Each month of each year
- Each year
- Each month across all years *
- The grand total
---
ROLLUP peels columns off from the right: (year, month, day), (year, month), (year), (). January of every year together would need a separate query, or CUBE in databases that have it.
```

```task
Show **course_id**, the number of enrolments as **n** and the best mark as **best** for each course, with a grand total line at the end.
--- starter
SELECT course_id, COUNT(*) AS n, MAX(marks) AS best
FROM enrollments
GROUP BY course_id
--- answer
SELECT course_id, COUNT(*) AS n, MAX(marks) AS best FROM enrollments GROUP BY course_id WITH ROLLUP;
--- hint
Add `WITH ROLLUP` after the `GROUP BY` columns.
```

```recall
What rows does <code>GROUP BY a, b WITH ROLLUP</code> add?
---
A subtotal for each a, and one grand total. The rolled-up columns show NULL.
```
```recall
How do you tell a ROLLUP total from a real NULL group?
---
GROUPING(column) returns 1 for the rolled-up row and 0 otherwise.
```
