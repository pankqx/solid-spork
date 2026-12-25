---
title: From the drawing to the tables
world: empty
minutes: 10
blurb: A few rules turn any ER diagram into CREATE TABLE.
---
| In the drawing | In the database |
|---|---|
| Entity | A table |
| One to many | A foreign key on the **many** side |
| Many to many | A new table with two foreign keys |
| One to one | A foreign key on either side, marked `UNIQUE` |
| Weak entity | A table whose key includes the owner's key, `ON DELETE CASCADE` |
| Multivalued attribute | A table with (owner key, value) |
| Attribute of a relationship | A column where the relationship's key lives |

Here is the hostel from the last step.

```sql run
CREATE TABLE wardens (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL);
CREATE TABLE blocks (
  id INT PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE,
  warden_id INT NOT NULL UNIQUE,              -- one to one
  FOREIGN KEY (warden_id) REFERENCES wardens(id)
);
CREATE TABLE rooms (
  id INT PRIMARY KEY,
  block_id INT NOT NULL,                      -- one block, many rooms
  number INT NOT NULL,
  UNIQUE (block_id, number),
  FOREIGN KEY (block_id) REFERENCES blocks(id)
);
CREATE TABLE beds (                           -- weak entity
  room_id INT,
  bed_no INT,
  PRIMARY KEY (room_id, bed_no),
  FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE
);
SHOW TABLES;
```

Look at `UNIQUE (block_id, number)`. Block A and Block B can both have a room 101, but Block A cannot have two. Writing down such rules is half of design.

```quiz
Why is `warden_id` marked UNIQUE in `blocks`?
- To make it faster
- Without it, one warden could look after many blocks, so it would be one to many *
- Foreign keys must be unique
---
A plain foreign key gives one-to-many. UNIQUE is what makes it one-to-one.
```

## Specialisation

Three ways to store *Person, who is a Student or a Professor*:

1. **One table** with a `kind` column and many NULLs. Simple; loses some rules.
2. **A table for each kind** with everything repeated. Hard to ask "all people".
3. **A shared table plus one for each kind**, joined one to one by the same id. Clean; needs joins.

```task
Students (table `students`, already in the starter) join clubs. Create **clubs** (**id** whole number primary key, **name** text up to 30, required, no two the same) and the linking table **memberships** (**student_id**, **club_id**, and **joined** as a date, required). A student can join each club only once. Both links need foreign keys.
--- starter
CREATE TABLE students (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL);
--- answer
CREATE TABLE students (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL); CREATE TABLE clubs (id INT PRIMARY KEY, name VARCHAR(30) NOT NULL UNIQUE); CREATE TABLE memberships (student_id INT, club_id INT, joined DATE NOT NULL, PRIMARY KEY (student_id, club_id), FOREIGN KEY (student_id) REFERENCES students(id), FOREIGN KEY (club_id) REFERENCES clubs(id));
--- hint
"Only once" means the pair is the primary key: `PRIMARY KEY (student_id, club_id)`.
--- hint
`joined` belongs to the pair, so it is a column of `memberships`.
```

```recall
How do one-to-many, many-to-many and one-to-one become tables?
---
One-to-many: a foreign key on the many side. Many-to-many: a linking table with both keys. One-to-one: a foreign key with UNIQUE.
```
```recall
Where do you store phone numbers if a person can have several?
---
In their own table, with the person's key and the number as the primary key. A list inside one column cannot be searched or checked properly.
```
