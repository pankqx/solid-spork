---
title: Indexes in MongoDB
db: mongo
world: trips
minutes: 10
blurb: The same stepwell, with a rule of thumb of its own.
---
Everything you learned about B+trees holds here too. There are three thousand trips in this collection.

```js run
db.trips.find({ rider: 7 }).explain('executionStats')
```

`COLLSCAN` means it read the whole collection: `totalDocsExamined` is 3000. Now add an index and look again.

```js run
db.trips.createIndex({ rider: 1 })
db.trips.find({ rider: 7 }).explain('executionStats')
```

`IXSCAN`, then `FETCH`. The number to watch is **documents examined against documents returned**. Equal is perfect.

## The ESR rule

For a compound index, order the fields: **E**quality, **S**ort, **R**ange.

```js run
db.trips.createIndex({ city: 1, at: -1, fare: 1 })
db.trips.find({ city: 'Kochi', fare: { $gt: 500 } }).sort({ at: -1 }).limit(5).explain('executionStats')
```

City is an equality, `at` is the sort, fare is the range. The index gives the documents already sorted, so there is no `SORT` stage, and it can stop after five.

```quiz
`find({ shop: 5, price: { $lt: 100 } }).sort({ sold: -1 })`. Which index follows ESR?
- { shop: 1, price: 1, sold: -1 }
- { shop: 1, sold: -1, price: 1 } *
- { price: 1, shop: 1, sold: -1 }
---
With the range before the sort, the entries are not in `sold` order any more, and MongoDB has to sort in memory.
```

## Kinds of index

| Kind | For |
|---|---|
| Single field, compound | almost everything |
| **Multikey** | made by itself when a field is a list: one entry per element |
| Unique | no repeats: `{ unique: true }` |
| **Partial** | only some documents: `{ partialFilterExpression: { status: 'open' } }` |
| **TTL** | deletes documents after a time: `{ expireAfterSeconds: 3600 }` on a date |
| Text, 2dsphere, hashed | word search, maps, sharding |

```task
Drivers' phones show **booked** trips in one **city**, newest first (`at`). Create the best index for `find({ city: ..., status: 'booked' }).sort({ at: -1 })`, with the fields in the order **city, status, at**.
--- starter
db.trips.createIndex()
--- answer
db.trips.createIndex({ city: 1, status: 1, at: -1 })
--- hint
Two equalities, then the sort, in its own direction.
```

```recall
What is the ESR rule?
---
In a compound index put the fields used for Equality first, then the Sort fields, then the Range fields.
```
```recall
What do COLLSCAN and IXSCAN mean in explain?
---
COLLSCAN reads every document in the collection. IXSCAN reads part of an index.
```
```recall
What does a TTL index do?
---
A background job deletes documents a set number of seconds after the date in the indexed field. Good for sessions, codes and logs.
```
