---
title: Six ways to break an index
world: rides
setup: |
  CREATE INDEX by_when ON rides (booked_at);
  CREATE INDEX by_phone ON rides (phone);
  CREATE INDEX by_city ON rides (city);
  CREATE INDEX by_rider ON rides (rider_id);
minutes: 10
blurb: The index is there. The query cannot use it. Why?
---
An index is sorted by the **column's own value**. If the condition hides the column, the order is useless. A condition that can use an index is called **sargable**.

**1. A function around the column.**

```sql run
EXPLAIN SELECT * FROM rides WHERE DATE(booked_at) = '2025-03-01';
```

Turn it around, so that the column stands alone:

```sql run
EXPLAIN SELECT * FROM rides WHERE booked_at >= '2025-03-01' AND booked_at < '2025-03-02';
```

**2. Arithmetic on the column.** `rider_id + 1 = 13` cannot use it. `rider_id = 12` can.

**3. A pattern that starts with %.** `LIKE 'Mang%'` is a range. `LIKE '%uru'` is a scan.

**4. The wrong type.** `phone` is text:

```predict
There is an index on phone. Does this use it?
---
EXPLAIN SELECT * FROM rides WHERE phone = 9812345678;
---
- Yes
- No, because the number forces MySQL to convert every phone *
---
Many texts equal the number 5: '5', '05', '5.0'. So MySQL must turn each row's text into a number and compare. Write the value as text: `phone = '9812345678'`. This one takes down real websites.
```

**5. OR across different columns.** `rider_id = 5 OR fare = 90` needs an index on **both**. Then MySQL can merge them.

**6. Not starting from the left** of a composite index, from the last step but one.

```quiz
Which of these can use an index on `email`?
- `LOWER(email) = 'a@b.c'`
- `email LIKE 'asha%'` *
- `email LIKE '%@mail.test'`
---
Only the second leaves the column bare and fixes its beginning. For the first, remember that MySQL's default comparison ignores case anyway.
```

```real
MySQL 8 can index an expression: `CREATE INDEX by_day ON rides ((DATE(booked_at)))`. Then the first query above can use it. It is handy when you cannot change the query.
```

```task
Rewrite the query so that it finds the same rides, all those booked in **April 2025**, but can use the index on `booked_at`. Show **id** and **booked_at**.
--- starter
SELECT id, booked_at
FROM rides
WHERE YEAR(booked_at) = 2025 AND MONTH(booked_at) = 4 AND id < 0;
--- answer
SELECT id, booked_at FROM rides WHERE booked_at >= '2025-04-01' AND booked_at < '2025-05-01';
--- hint
From the first moment of April up to, but not including, the first of May. (Remove the `id < 0`, too.)
--- ban
month\s*\(
year\s*\(
```

```recall
What does sargable mean?
---
The condition leaves the indexed column on its own, so the database can search the index: <code>col = x</code>, not <code>f(col) = x</code>.
```
```recall
Why is comparing a text column with a number slow?
---
MySQL converts every row's text to a number to compare it, so the index on the text column cannot be used.
```
