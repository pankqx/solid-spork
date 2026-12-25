---
title: $group
db: mongo
world: films
minutes: 9
blurb: The _id of a group is the thing you group by. The rest are totals.
---
```js run
db.films.aggregate([
  { $group: {
      _id: '$language',
      films: { $sum: 1 },
      votes: { $sum: '$votes' },
      best: { $max: '$rating' }
  } },
  { $sort: { films: -1, _id: 1 } }
])
```

`$sum: 1` adds one for each document, which is a count. The new documents have only the fields you made here; the old ones are gone.

- **Everything in one group:** `_id: null`.
- **Several keys:** `_id: { lang: '$language', year: '$year' }`.
- **Collect values:** `$push` keeps all of them, `$addToSet` only the different ones.

```js run
db.films.aggregate([
  { $group: { _id: '$director.name', films: { $push: '$title' }, average: { $avg: '$rating' } } },
  { $sort: { _id: 1 } }
])
```

```predict
Faiz Ali directed The Last Tiffin (7.2) and an unrated draft (null). What is his average?
---
db.films.aggregate([
  { $match: { 'director.name': 'Faiz Ali' } },
  { $group: { _id: null, a: { $avg: '$rating' } } }
])
---
- 3.6
- 7.2 *
- null
---
As in SQL, `$avg` skips anything that is not a number.
```

A `$match` after a `$group` is HAVING:

```js run
db.films.aggregate([
  { $group: { _id: '$language', n: { $sum: 1 } } },
  { $match: { n: { $gt: 1 } } }
])
```

```task
For each **year**, give the number of films as **n** and the total votes as **votes**, only for years with **more than one** film, sorted by year.
--- starter
db.films.aggregate([

])
--- answer
db.films.aggregate([{ $group: { _id: '$year', n: { $sum: 1 }, votes: { $sum: '$votes' } } }, { $match: { n: { $gt: 1 } } }, { $sort: { _id: 1 } }])
--- hint
Group, then match on `n`, then sort by `_id`, which is the year now.
```

```recall
In $group, what is _id?
---
The grouping key: a field, an expression, an object of several fields, or null for a single group.
```
```recall
How do you count documents per group?
---
<code>{ $sum: 1 }</code>, or <code>{ $count: {} }</code>.
```
