---
title: A table joined to itself
minutes: 8
blurb: When a row points at another row of the same table.
---
In `professors`, `mentor_id` holds the `id` of another professor. To show each one beside their mentor, use the same table twice with two different names.

```sql run
SELECT p.name, m.name AS mentor
FROM professors p
LEFT JOIN professors m ON m.id = p.mentor_id;
```

Think of `p` and `m` as two printed copies of the same page. You look up a name in one and its mentor in the other.

Self joins also compare rows with each other. Which students share a city?

```sql run
SELECT a.name, b.name AS other, a.city
FROM students a
JOIN students b ON b.city = a.city AND a.id < b.id;
```

```predict
What is `a.id < b.id` for?
---
SELECT COUNT(*) FROM students a JOIN students b ON b.city = a.city;
---
- It sorts the result
- It stops people pairing with themselves, and each pair appearing twice *
- It makes the query faster
---
Without it, Asha pairs with Asha, and Asha with Divya as well as Divya with Asha. Demanding that one id is smaller leaves exactly one of each pair.
```

```task
Show the **name** of every professor who earns **less than their own mentor**, with the mentor's name as **mentor**.
--- starter
SELECT p.name
FROM professors p
--- answer
SELECT p.name, m.name AS mentor FROM professors p JOIN professors m ON m.id = p.mentor_id WHERE p.salary < m.salary;
--- hint
Join `professors m ON m.id = p.mentor_id`, then compare the two salaries.
--- also
INSERT INTO professors VALUES (20, 'Rich', 1, 200000, 1);
```

```recall
What do you need to join a table to itself?
---
Two different aliases, so that MySQL (and you) can tell the two copies apart.
```
```recall
How do you list each pair of matching rows only once in a self join?
---
Add a condition such as <code>a.id &lt; b.id</code>.
```
