---
title: Create a table
world: empty
minutes: 9
blurb: Choosing a type is choosing what can never go wrong.
---
A table starts with a name and a list of columns, each with a type.

```sql run
CREATE TABLE books (
  id        INT PRIMARY KEY AUTO_INCREMENT,
  title     VARCHAR(120) NOT NULL,
  price     DECIMAL(7,2) NOT NULL,
  pages     SMALLINT UNSIGNED,
  published DATE,
  added_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

Watch it appear beside the page. Now put something in it:

```sql run
INSERT INTO books (title, price, pages, published)
VALUES ('The Well at Night', 299.00, 212, '2021-06-01'),
       ('Counting Rain', 180.50, 96, NULL);
SELECT * FROM books;
```

You gave no `id` and no `added_at`. `AUTO_INCREMENT` hands out the next number, and `DEFAULT` fills in the time.

## The types you will use

| For | Use | Not |
|---|---|---|
| Whole numbers | `INT`, `BIGINT` for ids of big tables | `VARCHAR` |
| Money | `DECIMAL(10,2)` | `FLOAT`, `DOUBLE` |
| Short text | `VARCHAR(n)` | `CHAR`, unless the length is fixed |
| Long text | `TEXT` | `VARCHAR(5000)` |
| A day | `DATE` | `VARCHAR` |
| A moment | `DATETIME` or `TIMESTAMP` | `VARCHAR` |
| Yes or no | `BOOLEAN` (stored as `TINYINT(1)`) | `'Y'`/`'N'` |
| One of a few words | `ENUM('new','paid')` or a small table | free text |

```predict
Why not store money as DOUBLE? Look at this.
---
SELECT 0.1e0 + 0.2e0 = 0.3e0 AS equal_as_double, 0.1 + 0.2 = 0.3 AS equal_as_decimal;
---
- Both are 1
- The first is 0, the second is 1 *
- Both are 0
---
DOUBLE stores numbers in binary, and 0.1 has no exact binary form. The error is tiny, until you add a million rows or compare two totals. DECIMAL stores the digits exactly.
```

```note
**Phone numbers and PIN codes are text.** You never add them up, and a leading zero or `+91` matters.
```

```task
Create a table **rooms** with: **id** whole number, primary key, auto increment; **name** text up to 30, required; **seats** whole number, required; **rent** money with 8 digits in all and 2 decimals.
--- starter
CREATE TABLE rooms (

);
--- answer
CREATE TABLE rooms (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(30) NOT NULL, seats INT NOT NULL, rent DECIMAL(8,2));
--- hint
"Required" is `NOT NULL`. Money here is `DECIMAL(8,2)`.
```

```recall
Which type for money, and why?
---
DECIMAL. It stores digits exactly. FLOAT and DOUBLE store binary approximations, so sums and comparisons drift.
```
```recall
What does VARCHAR(50) store for the word "hi"?
---
The two characters plus one length byte. The 50 is a limit, not reserved space.
```
```recall
DATETIME or TIMESTAMP?
---
TIMESTAMP is stored in UTC and shown in the session's time zone, and ends in 2038. DATETIME stores exactly what you write, with no zone.
```
