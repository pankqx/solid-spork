---
title: Order, and only the first few
minutes: 7
blurb: Without ORDER BY, a database owes you no particular order.
---
Rows in a table have no order, any more than coins in a bag do. They often come back by primary key, but that is a habit, not a promise. If order matters, ask for it.

```sql run
SELECT name, cgpa FROM students ORDER BY cgpa DESC;
```

`DESC` is largest first. `ASC`, smallest first, is what you get if you say nothing. In MySQL, NULLs count as smaller than everything, so they come last here.

Sort by more than one thing to break ties:

```sql run
SELECT dept_id, name, salary
FROM professors
ORDER BY dept_id, salary DESC;
```

## LIMIT

```sql run
SELECT name, cgpa FROM students ORDER BY cgpa DESC LIMIT 3;
```

`LIMIT 3 OFFSET 3` skips three and gives the next three. That is how a simple "page 2" works.

```predict
Dr. Bose and Dr. Anand both earn 98000. What is true about this query?
---
SELECT name, salary FROM professors ORDER BY salary DESC LIMIT 4;
---
- It always returns Dr. Bose fourth
- Either of the two could be fourth *
- It returns both, so five rows
---
They tie, and nothing says who goes first. With the same data the answer can change after an upgrade or a new index. Add a second column, such as `ORDER BY salary DESC, id`, whenever you use LIMIT.
```

```task
Show **name** and **salary** of the **three lowest-paid** professors in departments **1, 2 and 3**, lowest first. If two earn the same, the smaller `id` comes first.
--- starter
SELECT name, salary
FROM professors
--- answer
SELECT name, salary FROM professors WHERE dept_id IN (1, 2, 3) ORDER BY salary, id LIMIT 3;
--- hint
First filter, then sort, then limit. They are written in that order too.
```

```recall
In what order do rows come back without ORDER BY?
---
No promised order. It is often primary-key order in MySQL, but it can change with the plan, the version or the data.
```
```recall
Why add a unique column at the end of ORDER BY when you use LIMIT?
---
To break ties. Otherwise equal rows can swap places between runs, and paging can show a row twice or never.
```
```recall
Where do NULLs go in MySQL with <code>ORDER BY x ASC</code>?
---
First. MySQL treats NULL as lower than any value. With DESC they come last.
```
