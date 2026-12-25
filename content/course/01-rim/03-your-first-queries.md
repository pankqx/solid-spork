---
title: Your first queries
minutes: 7
blurb: SELECT is the word you will type more than any other.
---
A query has a shape: **what** you want, then **where** it comes from.

```sql run
SELECT name, cgpa FROM students;
```

`*` stands for every column. It is handy when you are looking around. In a real program, name the columns you need, so that a new column added next year does not surprise your code.

You can also calculate. Nothing in the table changes; the sum is only in the answer.

```sql run
SELECT name, salary, salary * 12 AS yearly
FROM professors;
```

`AS yearly` gives the new column a name, called an **alias**.

To see each different value once, use `DISTINCT`.

```sql run
SELECT DISTINCT city FROM students;
```

```predict
Several students share a city, and one student has none. How many rows come back?
---
SELECT DISTINCT city FROM students;
---
- 6
- 7 *rows
- 12
---
Six different cities, plus one row for NULL. DISTINCT treats all the NULLs as one group.
```

SQL does not care about capital letters in its own words or about line breaks. `select name from students` is the same query. Most people write the keywords in capitals because it is easier to read. A semicolon ends a statement.

```sql run error
SELECT nme FROM students;
```

That one failed on purpose. Get used to reading errors: they nearly always say exactly what is wrong. Fix the spelling and run it again.

```task
List every professor's **name** and what they would earn with a 10% raise, in a column called **new_salary**.
--- starter
SELECT name,
FROM professors;
--- answer
SELECT name, salary * 1.1 AS new_salary FROM professors;
--- hint
Multiply `salary` by `1.1`.
--- hint
Give the result a name with `AS new_salary`.
```

```recall
What does an alias do in a query?
---
It names a column or table for this query only, as in <code>salary * 12 AS yearly</code>. The table itself does not change.
```
```recall
Why avoid <code>SELECT *</code> in a program?
---
It fetches columns you do not need, stops some indexes from answering on their own, and changes its result when someone adds a column.
```
