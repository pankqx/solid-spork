---
title: A line of stages
db: mongo
world: films
minutes: 8
blurb: Think of a kitchen line. Each cook does one thing and passes it on.
---
`aggregate` takes a **list of stages**. The documents go through the first; whatever comes out goes into the second; and so on.

```js run
db.films.aggregate([
  { $match: { year: { $gte: 2022 } } },
  { $sort: { rating: -1 } },
  { $limit: 3 },
  { $project: { _id: 0, title: 1, rating: 1 } }
])
```

Open **Stage by stage** and step through it. Each stair shows how many documents came out.

| Stage | Like |
|---|---|
| `$match` | `WHERE`, or `HAVING` when it comes after a group |
| `$project` | the column list |
| `$set` (also `$addFields`) | add a computed column, keep the rest |
| `$sort`, `$limit`, `$skip` | the same words |
| `$count` | `COUNT(*)` |

In `$project` and `$set`, a string that starts with `$` means "the value of this field":

```js run
db.films.aggregate([
  { $set: { hours: { $round: [{ $divide: ['$minutes', 60] }, 1] } } },
  { $project: { title: 1, hours: 1 } }
])
```

```predict
The order of stages matters. What does this one do?
---
db.films.aggregate([
  { $limit: 3 },
  { $match: { language: 'Kannada' } }
])
---
- Finds 2 Kannada films
- Takes any 3 films, then keeps the Kannada ones among them: 1 *
- Is an error
---
Unlike `find`, where MongoDB sorts out the order, a pipeline does exactly what you wrote, in the order you wrote it. Put `$match` first: it is right more often, and it is the only place where it can use an index.
```

```task
For films with **more than 5000 votes**, show **title** and a new field **thousands** (votes divided by 1000), without `_id`, sorted by `thousands`, largest first.
--- starter
db.films.aggregate([

])
--- answer
db.films.aggregate([{ $match: { votes: { $gt: 5000 } } }, { $project: { _id: 0, title: 1, thousands: { $divide: ['$votes', 1000] } } }, { $sort: { thousands: -1 } }])
--- hint
`thousands: { $divide: ['$votes', 1000] }`
```

```recall
What is an aggregation pipeline?
---
A list of stages. Documents pass through them in order, and each stage's output is the next one's input.
```
```recall
Why should $match come as early as possible?
---
Later stages get fewer documents, and only a $match at the start can use an index.
```
