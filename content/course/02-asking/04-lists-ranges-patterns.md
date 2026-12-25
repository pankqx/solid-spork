---
title: Lists, ranges and patterns
minutes: 8
blurb: Three shortcuts that make conditions shorter and clearer.
---
## IN: one of a list

```sql run
SELECT name, city FROM students WHERE city IN ('Kochi', 'Pune', 'Chennai');
```

It is the same as three `=` joined with `OR`, and easier to read.

```trap
`NOT IN` with a NULL in the list never returns anything. `city NOT IN ('Pune', NULL)` has to ask whether the city differs from an unknown value, and the answer is always unknown.
```

## BETWEEN: a range with both ends

```sql run
SELECT name, cgpa FROM students WHERE cgpa BETWEEN 7.10 AND 7.90;
```

Both 7.10 and 7.90 are included. Always.

```trap
`BETWEEN '2025-06-01' AND '2025-06-30'` on a column with times misses almost all of the 30th, because `'2025-06-30'` means midnight at the start of that day. Write `>= '2025-06-01' AND < '2025-07-01'` instead. It works for every month and every type.
```

## LIKE: a pattern

`%` stands for any number of characters, even none. `_` stands for exactly one.

```sql run
SELECT name FROM students WHERE name LIKE 'A%';
```

```predict
Which names does this find?
---
SELECT name FROM students WHERE name LIKE '%an';
---
- Names that contain "an" anywhere
- Names that end with "an" *
- Names that start with "an"
---
The `%` is only at the front, so the name must finish with "an". Fatima Khan does. Anand would not.
```

For anything `LIKE` cannot say, MySQL has `REGEXP`:

```sql run
SELECT name FROM students WHERE name REGEXP '^[A-F].*(a|n)$';
```

```task
Show **name** and **salary** of professors in departments **1, 3 or 4** who earn **from 90000 to 120000**, both ends included.
--- starter
SELECT name, salary
FROM professors
--- answer
SELECT name, salary FROM professors WHERE dept_id IN (1, 3, 4) AND salary BETWEEN 90000 AND 120000;
--- hint
Use `IN` for the departments and `BETWEEN` for the salary, joined with `AND`.
--- also
INSERT INTO professors VALUES (20, 'Edge', 4, 120000, NULL), (21, 'Out', 2, 100000, NULL);
```

```recall
Does BETWEEN include its two ends?
---
Yes, both. <code>x BETWEEN 1 AND 3</code> is <code>x &gt;= 1 AND x &lt;= 3</code>.
```
```recall
In LIKE, what do % and _ mean?
---
% is any number of characters, including none. _ is exactly one character.
```
```recall
What goes wrong with <code>NOT IN (1, 2, NULL)</code>?
---
It never returns true. For any value that is not 1 or 2, comparing with NULL leaves the answer unknown, so no rows pass.
```
