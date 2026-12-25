---
title: One line per group
minutes: 9
blurb: GROUP BY sorts rows into piles, then works out something about each pile.
---
How many students come from each city? You could run one query per city. Or make a pile for each city and count every pile.

```sql run
SELECT city, COUNT(*) AS students
FROM students
GROUP BY city;
```

Look at it **step by step**. At `GROUP BY` the rows gather into coloured groups. At `SELECT`, each group becomes one line.

That gives the golden rule: **after GROUP BY, one group is one row**. So every column you show must either be what you grouped by, or an aggregate.

```predict
What happens here?
---
SELECT city, name, COUNT(*)
FROM students
GROUP BY city;
---
- It shows the first name from each city
- MySQL refuses, error 1055 *
- It shows every name
---
Mangaluru has four students but only one row to put a name in. Either group by name as well, or say which you want, such as `MIN(name)` or `GROUP_CONCAT(name)`.
```

You can group by several columns. Then each different **combination** is a group.

```sql run
SELECT dept_id, city, COUNT(*) AS n
FROM students
GROUP BY dept_id, city
ORDER BY dept_id, city;
```

And by an expression:

```sql run
SELECT YEAR(joined) AS year, COUNT(*) AS n
FROM students
GROUP BY YEAR(joined)
ORDER BY year;
```

`GROUP_CONCAT` collects a pile into one piece of text, which is lovely for quick reports:

```sql run
SELECT city, GROUP_CONCAT(name ORDER BY name SEPARATOR ', ') AS who
FROM students
GROUP BY city;
```

```task
For each course, show **course_id**, the number of students as **students**, and the best mark as **best**. Order by `course_id`. Use only the `enrollments` table.
--- starter
SELECT course_id
FROM enrollments
--- answer
SELECT course_id, COUNT(*) AS students, MAX(marks) AS best FROM enrollments GROUP BY course_id ORDER BY course_id;
--- hint
One line per course means `GROUP BY course_id`.
```

```note
Rows with NULL in the grouping column form one group together. GROUP BY treats NULLs as the same, even though `=` does not.
```

```recall
After GROUP BY, what may appear in SELECT?
---
The grouping columns, anything decided by them (such as other columns of a table grouped by its primary key), and aggregates.
```
```recall
How does GROUP BY treat NULL?
---
All NULLs go into one group.
```
