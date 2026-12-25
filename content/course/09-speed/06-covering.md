---
title: When the index is enough
world: rides
setup: |
  CREATE INDEX by_rider ON rides (rider_id);
minutes: 7
blurb: Skip the second trip altogether.
---
A secondary index search makes a second trip to the table for the other columns. What if there are no other columns to fetch?

```sql run
EXPLAIN SELECT rider_id, id FROM rides WHERE rider_id = 12;
```

`Using index`: MySQL never opened the table. `rider_id` is in the index, and so is `id`, because every secondary index carries the primary key. The index **covers** the query.

Ask for one more column and the second trip is back:

```sql run
EXPLAIN SELECT rider_id, id, fare FROM rides WHERE rider_id = 12;
```

You can add columns to an index just to cover a query that runs all the time:

```sql run
CREATE INDEX rider_fare ON rides (rider_id, fare);
EXPLAIN SELECT rider_id, SUM(fare) FROM rides WHERE rider_id = 12;
```

```predict
Which of these can use only the index (rider_id, fare)?
---
EXPLAIN SELECT * FROM rides WHERE rider_id = 12;
---
- SELECT * ... WHERE rider_id = 12
- SELECT MAX(fare) ... WHERE rider_id = 12 *
- Both
---
`SELECT *` needs every column, so no index can cover it. This is the best practical reason to name your columns.
```

```task
Create one index named **city_when** so that the query in the starter is covered (`Using index`), then show its plan.
--- starter
EXPLAIN SELECT MAX(booked_at) FROM rides WHERE city = 'Pune';
--- answer
CREATE INDEX city_when ON rides (city, booked_at); EXPLAIN SELECT MAX(booked_at) FROM rides WHERE city = 'Pune';
--- hint
The index needs both columns the query mentions. Which one is compared with `=`?
```

```recall
What is a covering index?
---
An index that contains every column a query needs, so the table is not read at all. EXPLAIN shows "Using index".
```
```recall
Why does SELECT * prevent covering?
---
It asks for every column, and a secondary index almost never holds them all.
```
