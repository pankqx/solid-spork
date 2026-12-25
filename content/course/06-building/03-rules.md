---
title: Rules the data must obey
world: empty
minutes: 9
blurb: Your app will have bugs. The database can refuse to be fooled by them.
---
A **constraint** is checked on every change, whoever makes it: your app, an import script, or you at midnight.

```sql run
CREATE TABLE bookings (
  id     INT PRIMARY KEY AUTO_INCREMENT,
  guest  VARCHAR(50) NOT NULL,
  nights INT NOT NULL DEFAULT 1,
  status ENUM('held', 'paid', 'cancelled') NOT NULL DEFAULT 'held',
  start  DATE NOT NULL,
  finish DATE NOT NULL,
  CONSTRAINT some_nights CHECK (nights BETWEEN 1 AND 30),
  CONSTRAINT right_way_round CHECK (finish > start)
);
INSERT INTO bookings (guest, start, finish) VALUES ('Asha', '2025-09-01', '2025-09-02');
SELECT * FROM bookings;
```

Each of these breaks a different rule. Run them one at a time and read the messages.

```sql run error
INSERT INTO bookings (start, finish) VALUES ('2025-09-01', '2025-09-02');
```
```sql run error
INSERT INTO bookings (guest, nights, start, finish) VALUES ('Bilal', 45, '2025-09-01', '2025-10-16');
```
```sql run error
INSERT INTO bookings (guest, status, start, finish) VALUES ('Chitra', 'maybe', '2025-09-01', '2025-09-02');
```

```predict
A CHECK says `age >= 18`. Someone inserts a row with age NULL. What happens?
---
CREATE TABLE voters (name VARCHAR(20), age INT CHECK (age >= 18));
INSERT INTO voters VALUES ('Unknown', NULL);
SELECT COUNT(*) FROM voters;
---
- It is refused
- It goes in *
- It is stored as 18
---
CHECK refuses only what is **false**. `NULL >= 18` is unknown, so it passes. That is the opposite of WHERE, which keeps only what is **true**. If the value is required, add NOT NULL as well.
```

```note
Name your constraints. An error that says `right_way_round is violated` tells you more than `bookings_chk_2`.
```

```task
Create **reviews**: **id** whole number primary key; **stars** whole number, required, and only **1 to 5**; **comment** text up to 200, optional; **approved** `BOOLEAN`, required, `FALSE` unless told otherwise.
--- starter
CREATE TABLE reviews (

);
--- answer
CREATE TABLE reviews (id INT PRIMARY KEY, stars INT NOT NULL CHECK (stars BETWEEN 1 AND 5), comment VARCHAR(200), approved BOOLEAN NOT NULL DEFAULT FALSE);
--- hint
`CHECK (stars BETWEEN 1 AND 5)` and `DEFAULT FALSE`.
```

```recall
Does a CHECK constraint accept NULL?
---
Yes. CHECK rejects only when the condition is false, and a comparison with NULL is unknown. Add NOT NULL to require a value.
```
```recall
Why put rules in the database when the app already checks them?
---
Many programs and people write to the same database, apps have bugs, and two requests can race. The database is the one place every change must pass.
```
