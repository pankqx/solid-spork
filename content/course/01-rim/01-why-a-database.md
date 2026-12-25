---
title: Why not just a spreadsheet?
minutes: 6
blurb: Before learning a tool, it helps to feel the problem it solves.
---
Imagine a college keeps its students in a spreadsheet. It works well for one clerk and forty students. Then the college grows, and five things go wrong.

- **Two people save at once.** The second save wipes out the first.
- **The same fact lives in many places.** Asha moves to Udupi. One sheet says Udupi, three still say Mangaluru.
- **Nothing stops bad data.** Someone types `ninety` in the marks column.
- **Finding things gets slow.** Every search reads the whole file.
- **The power goes out halfway through a save.** Now the file is half old and half new.

A **database** is an organised collection of data. A **database management system**, or DBMS, is the program that guards it. MySQL and MongoDB are both DBMSs. You never touch the files yourself. You ask the DBMS, and it does the careful work: many people at once, rules for what is allowed, fast search, and no half-finished saves.

Here is one. This is a real, running MySQL-style database inside your browser. Press **Run**.

```sql run
SELECT * FROM students;
```

That line is **SQL**, the language nearly every relational database speaks. It says: show me everything from the table called `students`. You can see the same table beside this page (or below it on a phone). It will change whenever you change the data.

```predict
The college has a table called departments too. Philosophy has no building yet. How will the database show that?
---
SELECT name, building FROM departments;
---
- As an empty space
- As 0
- As NULL *
- It will refuse to show the row
---
`NULL` means there is no value here. It is not zero and not an empty word. You will meet it often, and it behaves in ways that surprise people.
```

```quiz
Which of the five spreadsheet problems does a rule like "marks must be a number from 0 to 100" solve?
- Two people saving at once
- Bad data getting in *
- Slow searching
---
Rules about what may be stored are called constraints. The database checks them on every single change, whoever makes it.
```

```recall
What is the difference between a database and a DBMS?
---
The database is the organised data. The DBMS is the program that stores it, protects it and answers questions about it, such as MySQL or MongoDB.
```
```recall
Name four problems with keeping shared data in plain files that a DBMS solves.
---
Many people changing data at once, the same fact repeated in several places, no rules to stop bad data, slow searching, and files left half-written after a crash. Any four.
```
