---
title: The table is an index too
world: rides
minutes: 9
blurb: Clustered and secondary indexes, and the hidden second trip.
---
In InnoDB the whole table **is** a B+tree, sorted by the primary key, with the full rows in its leaves. That is the **clustered index**. There can be only one, because rows can be stored in only one order.

Every other index is a **secondary index**. Its leaves hold the indexed column **and the primary key**, not the row.

So a search by a secondary index makes two trips:

1. Down the secondary index to find the primary key.
2. Down the clustered index to fetch the row. This is often called a **bookmark lookup**.

```sql run
CREATE INDEX by_rider ON rides (rider_id);
SELECT * FROM rides WHERE rider_id = 12;
```

Compare the rows read with a column that has no index:

```sql run
SELECT COUNT(*) FROM rides WHERE fare = 500;
```

## When MySQL ignores your index

```predict
Fares run from 60 to 900. There is an index on fare. Will MySQL use it here?
---
CREATE INDEX by_fare ON rides (fare);
EXPLAIN SELECT * FROM rides WHERE fare > 200;
---
- Yes, an index is always better
- No, it reads the whole table *
---
Five rides in six cost more than 200. Thousands of second trips, each to a different page, cost more than reading the table once from start to end. Try `fare > 880` in its place and the index is back. An index helps when it picks out a **small** part. How small a part is called **selectivity**.
```

```real
MySQL's guesses are not perfect. For a plain `=`, such as `status = 'done'`, it often takes the index even when most of the table matches, and a full scan would have been faster. That is one more reason not to index a column with only a few different values.
```

Rule of thumb: index columns that narrow things down a lot (email, phone, order number). An index only on a yes/no column rarely pays, unless the value you look for is rare.

## Indexes are not free

Every `INSERT`, `UPDATE` and `DELETE` must also change each index. Ten indexes mean eleven trees to keep up to date. They also take memory that data could use. Drop the ones nobody uses.

```quiz
Why should the primary key be short?
- Long keys are not allowed
- A copy of it is stored in every secondary index *
- It is typed often
---
A 36-character UUID as text is repeated in each entry of each secondary index. BIGINT takes 8 bytes.
```

```task
Create an index named **by_phone** on the `phone` column of `rides`.
--- starter
CREATE INDEX
--- answer
CREATE INDEX by_phone ON rides (phone);
--- hint
`CREATE INDEX name ON table (column);`
```

```recall
What is a clustered index in InnoDB?
---
The table itself, stored as a B+tree in primary-key order with full rows in the leaves. Each table has exactly one.
```
```recall
What is stored in the leaves of a secondary index?
---
The indexed columns and the primary key of the row. Fetching other columns needs a second trip through the clustered index.
```
```recall
Why might MySQL ignore an index for a range?
---
If the condition matches a large part of the table, the many second trips cost more than one full scan.
```
