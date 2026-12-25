---
title: Ask MySQL for its plan
world: rides
setup: |
  CREATE INDEX by_rider ON rides (rider_id);
  CREATE INDEX by_city_status ON rides (city, status);
minutes: 10
blurb: Never guess why a query is slow. EXPLAIN tells you.
---
Put `EXPLAIN` in front of a query. It is not run. You get the plan instead.

```sql run
EXPLAIN SELECT * FROM rides WHERE rider_id = 12;
```

Four columns matter most.

**type**: how the rows are found, from best to worst:

| type | Meaning |
|---|---|
| `const` | one row, by primary or unique key |
| `eq_ref` | one row for each earlier row, in a join |
| `ref` | all rows with this value, through an index |
| `range` | a stretch of an index: `<`, `BETWEEN`, `IN`, `LIKE 'x%'` |
| `index` | the whole index, start to end |
| `ALL` | the whole table |

**key**: the index chosen, or NULL.
**rows**: how many MySQL expects to read.
**Extra**: the small print. `Using filesort` means a separate sort. `Using temporary` means a temporary table. `Using index` is good news: the table itself was not needed.

```sql run
EXPLAIN SELECT * FROM rides WHERE fare > 890;
```
```sql run
EXPLAIN SELECT * FROM rides WHERE id BETWEEN 100 AND 120;
```
```sql run
EXPLAIN SELECT city, COUNT(*) FROM rides GROUP BY city;
```

```predict
Which access type will this get?
---
EXPLAIN SELECT * FROM rides WHERE city = 'Kochi' AND fare > 500;
---
- ALL
- ref, using by_city_status *
- const
---
The index finds the Kochi rides. The fare is not in it, so MySQL checks that on each row afterwards: `Using where`.
```

```real
`EXPLAIN ANALYZE SELECT ...` really runs the query and shows the measured time and rows beside the estimates. When the two are far apart, the statistics are stale: run `ANALYZE TABLE rides`. To find which queries need attention at all, turn on the **slow query log**.
```

```task
This query reads the whole table. Add **one** index, named **by_fare**, so that the plan becomes a `range`, and then show the plan again.
--- starter
EXPLAIN SELECT * FROM rides WHERE fare > 890;
--- answer
CREATE INDEX by_fare ON rides (fare); EXPLAIN SELECT * FROM rides WHERE fare > 890;
--- hint
Index the column in the WHERE.
```

```recall
In EXPLAIN, what do the types const, ref, range and ALL mean?
---
const: one row by unique key. ref: rows equal to a value through an index. range: part of an index. ALL: full table scan.
```
```recall
What do "Using filesort" and "Using index" tell you?
---
Filesort: rows are sorted in a separate step because no index gives the order. Using index: the index alone answered the query, without reading the table.
```
