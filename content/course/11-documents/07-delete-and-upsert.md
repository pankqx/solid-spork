---
title: Deleting, upserting, and doing both at once
db: mongo
world: bazaar
minutes: 8
blurb: Remove with care, create when missing, and find-and-change in one step.
---
```js run
db.orders.deleteMany({ status: 'cancelled' })
db.orders.countDocuments({})
```

`deleteMany({})` with an empty filter removes everything. As in SQL, run it as a `find` first.

## Upsert

"Update it, or create it if it is not there" is an option on update:

```js run
db.counters.updateOne({ _id: 'home' }, { $inc: { hits: 1 } }, { upsert: true })
db.counters.updateOne({ _id: 'home' }, { $inc: { hits: 1 } }, { upsert: true })
db.counters.find()
```

`$setOnInsert` sets fields only when a new document is made:

```js run
db.counters.updateOne(
  { _id: 'about' },
  { $inc: { hits: 1 }, $setOnInsert: { firstSeen: ISODate('2025-08-01') } },
  { upsert: true }
)
db.counters.find()
```

## Find and change in one step

`findOneAndUpdate` changes a document **and returns it**, with no gap in between. This is how you hand out invoice numbers, or let workers each take a different job:

```js run
db.jobs.insertMany([{ _id: 1, state: 'waiting' }, { _id: 2, state: 'waiting' }])
db.jobs.findOneAndUpdate(
  { state: 'waiting' },
  { $set: { state: 'running' } },
  { sort: { _id: 1 }, returnDocument: 'after' }
)
```

```predict
Without the `returnDocument` option, what do you get back?
---
db.products.findOneAndUpdate({ _id: 2 }, { $set: { price: 1 } }).price
---
- 1, the new price
- 680, the price before the change *
- Nothing
---
The default is the document as it was **before**. Ask for `returnDocument: 'after'` if you want the new one.
```

Many different writes can go in one trip with `bulkWrite`:

```js run
db.products.bulkWrite([
  { updateOne: { filter: { _id: 7 }, update: { $inc: { stock: 50 } } } },
  { deleteOne: { filter: { _id: 6 } } }
])
```

```task
Keep a tally of visits per city in a collection **visits**. With **one** update, add **1** to **n** for `_id` **'Goa'**, creating it if needed with **country** `'India'` set only when it is created.
--- starter
db.visits.updateOne()
--- answer
db.visits.updateOne({ _id: 'Goa' }, { $inc: { n: 1 }, $setOnInsert: { country: 'India' } }, { upsert: true })
--- hint
Two operators and the option `{ upsert: true }`.
```

```recall
What is an upsert in MongoDB?
---
An update with <code>{ upsert: true }</code>: change the matching document, or insert a new one built from the filter and the update if none matches.
```
```recall
What is findOneAndUpdate good for?
---
Changing a document and getting it back in one atomic step: job queues, counters, reservations.
```
