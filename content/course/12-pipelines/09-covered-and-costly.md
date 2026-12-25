---
title: Covered queries, and queries no index can save
db: mongo
world: trips
setup: |
  db.trips.createIndex({ city: 1, fare: 1 })
minutes: 8
blurb: The fastest read touches no document at all.
---
If the index holds every field the query uses and returns, MongoDB never opens the documents. That is a **covered query**, and `totalDocsExamined` is 0.

```js run
db.trips.find({ city: 'Pune', fare: { $gt: 700 } }, { _id: 0, city: 1, fare: 1 }).explain('executionStats')
```

```predict
We only remove `_id: 0` from the projection. What changes?
---
db.trips.find({ city: 'Pune', fare: { $gt: 700 } }, { city: 1, fare: 1 }).explain('executionStats').executionStats.totalDocsExamined
---
- Nothing, still 0
- It must open every matching document to get the _id *
- It becomes a COLLSCAN
---
`_id` is shown by default and is not in this index. (In InnoDB the primary key is in every index. In MongoDB it is not.)
```

## Where indexes do not help

- **`$ne`, `$nin`, `$not`**: "everything except" usually means nearly everything.
- **A regular expression without `^`**: `/kochi/` must look at every key. `/^Kochi/` can walk down the tree.
- **`/^kochi/i`**: ignoring case breaks it again. Store a lower-case copy of the field and search that. (For whole values, an index with a case-insensitive **collation** also works.)
- **`$where` and most `$expr`**: JavaScript, or calculations on each document.
- **`skip(100000)`**: it walks past them, as OFFSET does. Page by the last key.

```js run
db.trips.find({ city: /oc/ }).explain('executionStats')
```

It says IXSCAN, but look at the keys examined compared with the documents returned.

```real
Use `db.setProfilingLevel(1, { slowms: 100 })` to record slow operations, and `db.collection.aggregate([{ $indexStats: {} }])` to find indexes nobody uses. Keep the indexes you use most in memory: when they no longer fit, everything slows down at once.
```

```task
Return the **fare** only (no `_id`) of trips in **Delhi** that cost **more than 880**, in a way that the index above covers. Sort by fare.
--- starter
db.trips.find({ city: 'Delhi', fare: { $gt: 880 } })
--- answer
db.trips.find({ city: 'Delhi', fare: { $gt: 880 } }, { _id: 0, fare: 1 }).sort({ fare: 1 })
--- hint
Turn `_id` off in the projection.
```

```recall
What is a covered query in MongoDB, and how do you recognise it?
---
One answered from the index alone. explain shows totalDocsExamined: 0. The projection must exclude _id unless it is in the index.
```
```recall
Which regular expressions can use an index well?
---
Case-sensitive ones anchored at the start, such as /^Koc/.
```
