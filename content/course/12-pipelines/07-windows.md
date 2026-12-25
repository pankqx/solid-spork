---
title: Windows and running totals
db: mongo
world: bazaar
minutes: 8
blurb: "$setWindowFields is MongoDB's OVER (PARTITION BY ... ORDER BY ...)."
---
```js run
db.orders.aggregate([
  { $setWindowFields: {
      partitionBy: '$user',
      sortBy: { at: 1 },
      output: {
        nth: { $documentNumber: {} },
        soFar: { $sum: '$paid.amount', window: { documents: ['unbounded', 'current'] } }
      }
  } },
  { $project: { user: 1, at: 1, 'paid.amount': 1, nth: 1, soFar: 1 } }
])
```

| SQL | Here |
|---|---|
| `PARTITION BY` | `partitionBy` |
| `ORDER BY` in OVER | `sortBy` |
| `ROW_NUMBER()` | `$documentNumber` |
| `RANK()`, `DENSE_RANK()` | `$rank`, `$denseRank` |
| `LAG`, `LEAD` | `$shift` with `by: -1` or `by: 1` |
| `ROWS BETWEEN ...` | `window: { documents: [from, to] }` |
| `RANGE BETWEEN` days | `window: { range: [-6, 0], unit: 'day' }` |

```js run
db.orders.aggregate([
  { $match: { status: { $ne: 'cancelled' } } },
  { $setWindowFields: {
      sortBy: { at: 1 },
      output: { before: { $shift: { output: '$paid.amount', by: -1, default: 0 } } }
  } },
  { $project: { at: 1, 'paid.amount': 1, change: { $subtract: ['$paid.amount', '$before'] } } }
])
```

```quiz
A sum in `$setWindowFields` has no `window` setting. What does each document get?
- A running total
- The total of its whole partition *
- Its own value
---
SQL is different here: adding ORDER BY to a window gives a running total by itself. MongoDB always uses the whole partition unless you set `window`.
```

```task
Rank **products** within their **category** by **price**, highest first, with `$rank`, as a field **place**. Then keep only place 1 and show **name**, **category** and **price** without `_id`, sorted by category.
--- starter
db.products.aggregate([

])
--- answer
db.products.aggregate([{ $setWindowFields: { partitionBy: '$category', sortBy: { price: -1 }, output: { place: { $rank: {} } } } }, { $match: { place: 1 } }, { $sort: { category: 1 } }, { $project: { _id: 0, name: 1, category: 1, price: 1 } }])
--- hint
`output: { place: { $rank: {} } }`, then `$match: { place: 1 }`.
```

```recall
Which MongoDB stage does the work of SQL window functions?
---
$setWindowFields, with partitionBy, sortBy and output.
```
```recall
How do you get a running total in $setWindowFields?
---
$sum with <code>window: { documents: ['unbounded', 'current'] }</code> and a sortBy.
```
