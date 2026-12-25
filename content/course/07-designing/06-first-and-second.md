---
title: First and second normal form
world: empty
minutes: 9
blurb: One value in each box, and every fact about the whole key.
---
## 1NF: one value per box

This breaks it:

| roll | name | phones |
|---|---|---|
| 1 | Asha | 98450, 99001 |

You cannot search for one phone, or stop a repeat, or delete just one. So a column holds **one value**, not a list, and there are no `phone1`, `phone2`, `phone3` columns either. Give phones their own table.

## 2NF: no half-key facts

A table is in **second normal form** if it is in 1NF and no non-prime attribute depends on **part** of a candidate key. It can only go wrong when a key has several columns.

```sql run
CREATE TABLE results (
  roll INT, course INT,
  student VARCHAR(20), title VARCHAR(20), marks INT,
  PRIMARY KEY (roll, course)
);
INSERT INTO results VALUES
 (1, 101, 'Asha', 'Databases', 91), (1, 102, 'Asha', 'Networks', 78),
 (2, 101, 'Ravi', 'Databases', 64), (3, 101, 'Meera', 'Databases', 88);
SELECT * FROM results;
```

The key is (roll, course). But `student` depends on `roll` alone, and `title` on `course` alone. These are **partial dependencies**. "Databases" is stored three times. Only `marks` needs the whole key.

Each partial dependency becomes its own table:

- students(**roll**, student)
- courses(**course**, title)
- results(**roll, course**, marks)

```predict
We rename course 101 but miss a row. What does the database now believe?
---
CREATE TABLE results (roll INT, course INT, title VARCHAR(20), PRIMARY KEY (roll, course));
INSERT INTO results VALUES (1, 101, 'Databases'), (2, 101, 'Databases');
UPDATE results SET title = 'DBMS' WHERE course = 101 AND roll = 1;
SELECT DISTINCT course, title FROM results;
---
- Course 101 is called DBMS
- Course 101 has two names *
- The update is refused
---
Nothing stops it, because the table allows the same fact to be written many times. After the split, the title exists once and this mistake cannot be made.
```

```quiz
A table has a single-column primary key and is in 1NF. What can you say?
- It is automatically in 2NF, as long as that is its only candidate key *
- It is automatically in 3NF
- Nothing
---
With a one-column key there is no "part of the key" to depend on. Transitive dependencies, which 3NF is about, are still possible.
```

```task
Split it. Create **students_** (**roll** whole number primary key, **student** text up to 20 required) and **marks_** (**roll** and **course** whole numbers, together the primary key, and **marks** whole number), with a foreign key from `marks_.roll` to `students_`.
--- starter
CREATE TABLE students_ (

);
--- answer
CREATE TABLE students_ (roll INT PRIMARY KEY, student VARCHAR(20) NOT NULL); CREATE TABLE marks_ (roll INT, course INT, marks INT, PRIMARY KEY (roll, course), FOREIGN KEY (roll) REFERENCES students_(roll));
--- hint
Facts about the student go in one table, facts about the pair in the other.
```

```recall
What does 1NF require?
---
Every column holds a single, indivisible value. No lists and no repeating groups of columns.
```
```recall
What is a partial dependency, and which form forbids it?
---
A non-prime attribute that depends on only part of a composite candidate key. 2NF forbids it.
```
