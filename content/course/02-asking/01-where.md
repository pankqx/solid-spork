---
title: Keep only some rows
minutes: 7
blurb: WHERE is a gate. Each row walks up to it, and only some get through.
---
`WHERE` tests every row. If the condition is true, the row stays. If not, it falls away.

```sql run
SELECT name, city, cgpa
FROM students
WHERE cgpa >= 8;
```

Open **Step by step** above the result and walk through it. You will see all 12 students arrive, and then watch the ones below 8 drop out.

The comparisons are `=`, `<>` (not equal, also written `!=`), `<`, `>`, `<=` and `>=`. Text goes in single quotes, numbers do not.

```sql run
SELECT name FROM students WHERE city = 'Mangaluru';
```

```predict
MySQL's usual text rules ignore capital letters. What does this give?
---
SELECT name FROM students WHERE city = 'KOCHI';
---
- 0 rows
- 2 rows *rows
- An error
---
With the default collation, `KOCHI`, `Kochi` and `kochi` are equal. Other databases, such as PostgreSQL and MongoDB, do care about capitals.
```

Dates are written `'YYYY-MM-DD'` and compare in time order.

```task
Show the **name** and **joined** date of students who joined **on or after 1 January 2025**.
--- starter
SELECT name, joined
FROM students
--- answer
SELECT name, joined FROM students WHERE joined >= '2025-01-01';
--- hint
"On or after" is `>=`.
--- hint
Write the date in quotes: `'2025-01-01'`.
--- also
INSERT INTO students (name, city, dept_id, joined, cgpa) VALUES ('Test', 'Pune', 1, '2025-01-01', 8);
```

```trap
`WHERE city = Mangaluru` fails with *Unknown column 'Mangaluru'*. Without quotes, MySQL thinks it is a column name.
```

```recall
What does WHERE do, and when does it run?
---
It tests each row and keeps those where the condition is true. It runs right after FROM and JOIN, before any grouping or sorting.
```
```recall
Is <code>'Kochi' = 'KOCHI'</code> true in MySQL?
---
Yes, with the default collation (utf8mb4_0900_ai_ci), which ignores case and accents. A binary or _cs collation would say no.
```
