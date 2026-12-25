---
title: Working on lists without opening them
db: mongo
world: films
minutes: 9
blurb: "$filter, $map and $reduce: the same three you know from JavaScript or Python."
---
`$unwind` followed by `$group` to put things back together is slow and clumsy when you only want to work inside each document. Use list expressions.

```js run
db.films.aggregate([
  { $project: {
      title: 1,
      actors: { $map: { input: '$cast', as: 'c', in: { $toUpper: '$$c.name' } } },
      leads:  { $filter: { input: '$cast', as: 'c', cond: { $eq: ['$$c.role', 'lead'] } } },
      wages:  { $sum: '$cast.fee' }
  } }
])
```

`$$c` with **two** dollars is a variable: the element you are looking at now. One dollar means a field of the document.

- `$map` changes every element.
- `$filter` keeps some.
- `$reduce` folds the list into one value, with `$$value` (so far) and `$$this` (the next one).
- `$size`, `$first`, `$last`, `$arrayElemAt`, `$slice`, `$in`, `$sortArray`, `$setUnion`.

```js run
db.films.aggregate([
  { $project: { _id: 0, line: { $reduce: {
      input: '$genres', initialValue: '',
      in: { $concat: ['$$value', { $cond: [{ $eq: ['$$value', ''] }, '', ' / '] }, '$$this'] }
  } } } }
])
```

```predict
What is `$sum: '$cast.fee'` for Coconut Republic, whose fees are 35 and 10?
---
db.films.aggregate([{ $match: { _id: 3 } }, { $project: { _id: 0, w: { $sum: '$cast.fee' } } }])
---
- It is an error outside $group
- { w: 45 } *value
- { w: [35, 10] }
---
`'$cast.fee'` gives the list [35, 10], and in `$project` the accumulators `$sum`, `$avg`, `$min` and `$max` work across one document's list.
```

Decisions use `$cond` (if, then, else), `$switch` and `$ifNull`:

```js run
db.films.aggregate([
  { $project: { title: 1, grade: { $switch: {
      branches: [
        { case: { $gte: ['$rating', 8.5] }, then: 'must see' },
        { case: { $gte: ['$rating', 7] }, then: 'good' }
      ],
      default: 'skip or unrated'
  } } } }
])
```

```task
For every film show **title** and **expensive**: the list of **names** (only the names) of actors paid **50 or more**. Keep `_id`.
--- starter
db.films.aggregate([
  { $project: { title: 1 } }
])
--- answer
db.films.aggregate([{ $project: { title: 1, expensive: { $map: { input: { $filter: { input: '$cast', as: 'c', cond: { $gte: ['$$c.fee', 50] } } }, as: 'c', in: '$$c.name' } } } }])
--- hint
First `$filter` the cast, then `$map` the result to names.
--- hint
The `input` of `$map` can be the whole `$filter` expression.
```

```recall
What is the difference between $name and $$name in a pipeline?
---
$name is a field of the current document. $$name is a variable, such as the element in $map or $filter, or a system variable such as $$ROOT.
```
```recall
When should you use $filter or $map instead of $unwind?
---
When you only need to work on a list inside its own document. It avoids multiplying documents and grouping them back.
```
