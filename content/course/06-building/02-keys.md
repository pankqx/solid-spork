---
title: Choosing a key
world: empty
minutes: 9
blurb: Every row needs one name that never changes.
---
Some words you will meet, using a table of citizens with `aadhaar`, `email`, `name` and `city`:

- A **super key** is any set of columns that is unique: `{aadhaar}`, `{aadhaar, name}`, `{email, city}`.
- A **candidate key** is a super key with nothing extra: `{aadhaar}`, `{email}`.
- The **primary key** is the candidate key you choose.
- The others are **alternate keys**. Mark them `UNIQUE`.
- A key with several columns is a **composite key**.

## Natural or surrogate?

An email is unique today, but people change it, and every table that points to it would have to change too. So most tables use a **surrogate key**: a number with no meaning, only there to be a name.

```sql run
CREATE TABLE members (
  id    INT PRIMARY KEY AUTO_INCREMENT,
  email VARCHAR(100) NOT NULL UNIQUE,
  name  VARCHAR(60) NOT NULL
);
INSERT INTO members (email, name) VALUES ('asha@mail.test', 'Asha');
```

Keep the `UNIQUE` on email. Without it, the surrogate key would happily let the same person join twice.

```sql run error
INSERT INTO members (email, name) VALUES ('ASHA@mail.test', 'Someone else');
```

```predict
The failed insert took a number and gave nothing back. What id does Bilal get?
---
CREATE TABLE m2 (id INT PRIMARY KEY AUTO_INCREMENT, email VARCHAR(50) UNIQUE);
INSERT INTO m2 (email) VALUES ('a');
INSERT IGNORE INTO m2 (email) VALUES ('a');
INSERT INTO m2 (email) VALUES ('bilal');
SELECT id FROM m2 WHERE email = 'bilal';
---
- 2
- 3 *value
- 1
---
InnoDB does not take numbers back, so gaps are normal. Never use AUTO_INCREMENT for something that must have no gaps, such as invoice numbers.
```

## Composite keys

In a linking table the pair is the key. It stops the same student enrolling twice in the same course.

```sql run
CREATE TABLE attendance (
  member_id INT,
  day DATE,
  PRIMARY KEY (member_id, day)
);
INSERT INTO attendance VALUES (1, '2025-08-01'), (1, '2025-08-02'), (2, '2025-08-01');
SELECT * FROM attendance;
```

```task
Create **seats** for a cinema: **show_id** and **seat_no** (whole numbers) together form the primary key, and **booked_by** is text up to 40, optional.
--- starter
CREATE TABLE seats (

);
--- answer
CREATE TABLE seats (show_id INT, seat_no INT, booked_by VARCHAR(40), PRIMARY KEY (show_id, seat_no));
--- hint
Write `PRIMARY KEY (show_id, seat_no)` as its own line.
```

```recall
Super key, candidate key, primary key: what is the difference?
---
A super key is any unique set of columns. A candidate key is a super key with no column to spare. The primary key is the candidate key chosen to identify rows.
```
```recall
What is a surrogate key and why use one?
---
A meaningless generated id. It never changes, is small, and makes foreign keys cheap. Keep a UNIQUE constraint on the natural key as well.
```
```recall
Can a table have several UNIQUE columns? Can they be NULL?
---
Yes, many. In MySQL a UNIQUE column can hold many NULLs, because NULLs are not equal to each other.
```
