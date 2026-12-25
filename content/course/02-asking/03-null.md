---
title: NULL, the value that is not there
minutes: 10
blurb: The idea that trips up more people than any other in SQL. Take your time here.
---
`NULL` means **unknown**. Arjun has no `cgpa` yet. It is not zero. We just do not know it.

So ask yourself: is an unknown number equal to 8? You cannot say yes, and you cannot say no. SQL agrees, and answers `NULL`.

```sql run
SELECT NULL = 8, NULL <> 8, NULL = NULL, 5 + NULL;
```

Every answer is NULL, even `NULL = NULL`. Two unknown numbers might be the same, or might not.

`WHERE` keeps a row only when the condition is **true**. Unknown is not true, so the row is dropped.

```predict
Twelve students, and four live in Mangaluru. How many rows?
---
SELECT name FROM students WHERE city <> 'Mangaluru';
---
- 8
- 7 *rows
- 12
---
Vikram's city is NULL. Is an unknown city different from Mangaluru? Unknown. So he is in neither the Mangaluru list nor the not-Mangaluru list.
```

To ask about NULL itself, use `IS NULL` and `IS NOT NULL`.

```sql run
SELECT name FROM students WHERE cgpa IS NULL;
```

## Three-valued logic

| a | b | a AND b | a OR b |
|---|---|---|---|
| true | NULL | NULL | **true** |
| false | NULL | **false** | NULL |
| NULL | NULL | NULL | NULL |

There is a pattern. If the known side already settles the answer, NULL does not matter. `false AND anything` is false. `true OR anything` is true. Otherwise the answer stays unknown.

## Filling the gap

`COALESCE(a, b, c)` returns the first value that is not NULL. `IFNULL(a, b)` is MySQL's two-value version.

```sql run
SELECT name, COALESCE(city, 'not given') AS city FROM students WHERE id > 9;
```

```task
Show the **name** of every student who is **not** from Mangaluru, **including** those whose city is not known.
--- starter
SELECT name
FROM students
WHERE city <> 'Mangaluru'
--- answer
SELECT name FROM students WHERE city <> 'Mangaluru' OR city IS NULL;
--- hint
Add a second condition for the missing city.
--- hint
It should be joined with `OR`, and written `city IS NULL`.
--- why
MySQL has a shortcut for this: `NOT (city <=> 'Mangaluru')`. The `<=>` operator treats NULL as an ordinary value, so it always answers true or false.
```

```trap
`WHERE cgpa = NULL` is not an error. It runs, and always returns nothing. If a query mysteriously gives no rows, look for `= NULL`.
```

```recall
What is the result of <code>NULL = NULL</code>, and why?
---
NULL. NULL means unknown, and you cannot say whether two unknown values are equal.
```
```recall
What are <code>FALSE AND NULL</code> and <code>TRUE OR NULL</code>?
---
False and true. When the known side settles the answer, the unknown side does not matter.
```
```recall
A row has a NULL city. Does it pass <code>WHERE city &lt;&gt; 'Pune'</code>?
---
No. The comparison is NULL, and WHERE keeps only rows where the condition is true.
```
