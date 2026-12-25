---
title: Tables, rows and columns
minutes: 7
blurb: The whole relational world is built from one simple shape.
---
A **relational** database keeps data in tables. A table is about one kind of thing.

- A **row** is one of those things: one student.
- A **column** is one fact about it: the city. Every value in a column has the same type.
- The **primary key** is the column that tells rows apart. No two rows can share it, and it is never empty.

Ask MySQL how a table is built with `DESCRIBE`.

```sql run
DESCRIBE students;
```

Read it line by line. `id` is an `int`, a whole number, and `PRI` marks the primary key. `name` is text of up to 40 characters, and `NO` under `Null` means it can never be missing. `cgpa` is `decimal(4,2)`: four digits in all, two of them after the point.

`dept_id` is interesting. It does not hold the department's name, only its number. The name lives in one place, the `departments` table. If the college renames a department, one row changes and every student is up to date. That link is called a **foreign key**, and it is the reason this kind of database is called relational.

```predict
What do you get back?
---
SELECT name, city FROM students;
---
- Two columns, twelve rows *
- Six columns, two rows
- One row with two values
---
You get only the columns you name, in the order you name them. The rows are all still there: 12 of them.
```

```task
Show the **title** and **credits** of every course. The table is called `courses`.
--- starter
SELECT
--- answer
SELECT title, credits FROM courses;
--- hint
The pattern is `SELECT column, column FROM table;`
--- why
Rows can come back in any order unless you ask for one. You will learn how to ask soon.
```

```trap
Words like `students` and `Students` can be two different tables on a Linux server and the same table on Windows. Pick lower case and stay with it.
```

```recall
What makes a column a primary key?
---
Its values are unique and never NULL, so it tells every row apart from all others. A table has at most one primary key, though it can be made of several columns.
```
```recall
Why store <code>dept_id</code> in students instead of the department's name?
---
So the name is stored once, in departments. Changing it there changes it for everyone, and the two tables can never disagree.
```
