---
title: Client, server and the layers between
minutes: 8
blurb: What happens between pressing Enter and seeing the answer.
---
When you work with a real MySQL, two programs are talking. The **client** (a terminal, MySQL Workbench, your Python code) sends SQL text. The **server** does the work and sends rows back. They can be on the same laptop or in different countries.

Inside the server, your text goes through these hands:

1. **Parser**: is this valid SQL?
2. **Optimiser**: what is the cheapest way to answer it?
3. **Executor**: carry out that plan, row by row.
4. **Storage engine**: fetch and store the actual pages. In MySQL this is almost always **InnoDB**.

You are going to walk down through those layers in this course.

## Three ways to look at the same data

Textbooks call this the **three-schema architecture**, and exams love it.

| Level | Who cares | Example |
|---|---|---|
| External | One user or app | A view showing only names and marks |
| Conceptual | The designer | All tables, columns and links |
| Internal | The storage engine | Pages, indexes, files |

The point is **data independence**. You can add an index or move files (internal) without rewriting the tables: that is physical data independence. You can add a column (conceptual) without breaking an app that uses its own view: that is logical data independence, and it is the harder one to get.

## The families of SQL

| Family | What it does | Words |
|---|---|---|
| DDL, definition | Shapes tables | `CREATE` `ALTER` `DROP` `TRUNCATE` |
| DML, manipulation | Changes rows | `INSERT` `UPDATE` `DELETE` |
| DQL, query | Reads rows | `SELECT` |
| DCL, control | Who may do what | `GRANT` `REVOKE` |
| TCL, transactions | All or nothing | `COMMIT` `ROLLBACK` `SAVEPOINT` |

```quiz
You add an index to make a search faster, and no query has to change. Which kind of independence is that?
- Logical data independence
- Physical data independence *
- No independence
---
An index lives at the internal level. The tables look exactly the same to everyone above it.
```
```quiz
Which family does `TRUNCATE` belong to in MySQL?
- DML, because it removes rows
- DDL, because it drops and recreates the table *
- TCL
---
It empties the table by rebuilding it, so it cannot be rolled back in MySQL and it resets AUTO_INCREMENT.
```

```recall
What are the four main stages a query passes through inside MySQL?
---
Parser (is it valid?), optimiser (what is the cheapest plan?), executor (run the plan), storage engine (read and write the pages, usually InnoDB).
```
```recall
What is the difference between physical and logical data independence?
---
Physical: you can change how data is stored without changing the tables. Logical: you can change the tables without changing the apps and views that use them.
```
```recall
Which SQL family does each belong to: CREATE, UPDATE, GRANT, COMMIT?
---
CREATE is DDL, UPDATE is DML, GRANT is DCL, COMMIT is TCL.
```
