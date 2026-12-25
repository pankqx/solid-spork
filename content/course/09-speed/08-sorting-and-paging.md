---
title: Sorting and paging without tears
world: rides
setup: |
  CREATE INDEX by_when ON rides (booked_at);
  CREATE INDEX city_when ON rides (city, booked_at);
minutes: 9
blurb: Page 1 is instant and page 5000 takes ten seconds. Here is why.
---
An index is already sorted. If it matches your `ORDER BY`, MySQL reads along it and stops when it has enough.

```sql run
SELECT id, booked_at FROM rides ORDER BY booked_at DESC LIMIT 10;
```

Ten rows read. Without the index: all 6,000, then a sort.

Filter and sort together need a composite index: the filter column first, then the sort column.

```sql run
EXPLAIN SELECT id, booked_at FROM rides
WHERE city = 'Kochi'
ORDER BY booked_at DESC LIMIT 10;
```

No `Using filesort`. Inside "Kochi", the index is already in time order.

## The trouble with OFFSET

```predict
How many rows does MySQL read for this page?
---
SELECT id, booked_at FROM rides ORDER BY booked_at LIMIT 10 OFFSET 5000;
---
- 10
- 5,010 *
- 6,000
---
It cannot jump to the 5,000th entry. It walks past 5,000 rows and throws them away. The further you page, the slower it gets.
```

**Keyset pagination** remembers where the last page ended and continues from there:

```sql run
SELECT id, booked_at FROM rides
WHERE booked_at > '2025-10-17 11:51:36'
ORDER BY booked_at
LIMIT 10;
```

It reads ten rows, however deep you are. The price: you can go to the *next* page but not jump to page 73. For feeds and "load more" that is exactly right. Add the id to break ties: `WHERE (booked_at, id) > (?, ?) ORDER BY booked_at, id`.

```task
Rides are listed by `id`, **20 at a time**, and the last one shown was id **3180**. Fetch **id** and **city** of the next page without OFFSET.
--- starter
SELECT id, city FROM rides ORDER BY id
--- answer
SELECT id, city FROM rides WHERE id > 3180 ORDER BY id LIMIT 20;
--- hint
Continue after the last id you saw.
--- ban
offset
```

```recall
When can MySQL skip the sort for ORDER BY?
---
When it reads through an index whose order matches: the equality columns of the WHERE first, then the ORDER BY columns in the same direction.
```
```recall
What is keyset pagination, and why is it faster than OFFSET?
---
Ask for rows after the last key you saw, with WHERE key > ?. It starts at the right place in the index; OFFSET must read and discard all the rows before the page.
```
