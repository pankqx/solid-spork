---
title: Buckets, facets and saved results
db: mongo
world: bazaar
minutes: 8
blurb: The stages behind every shopping page's side panel.
---
**$bucket** sorts documents into ranges:

```js run
db.products.aggregate([
  { $bucket: {
      groupBy: '$price',
      boundaries: [0, 200, 500, 1000],
      default: 'premium',
      output: { n: { $sum: 1 }, names: { $push: '$name' } }
  } }
])
```

Each range includes its lower end and not its upper end.

**$facet** runs several small pipelines over the same documents. One trip gives you the results page, the total and the filters:

```js run
db.products.aggregate([
  { $match: { stock: { $gt: 0 } } },
  { $facet: {
      page: [{ $sort: { price: 1 } }, { $limit: 3 }, { $project: { name: 1, price: 1 } }],
      total: [{ $count: 'n' }],
      byCategory: [{ $sortByCount: '$category' }]
  } }
])
```

```predict
A product costs exactly 200. In which bucket does it go, with boundaries [0, 200, 500]?
---
db.p.insertOne({ price: 200 })
db.p.aggregate([{ $bucket: { groupBy: '$price', boundaries: [0, 200, 500] } }]).toArray()[0]._id
---
- 0
- 200 *value
- Both
---
Lower end included, upper end not. The bucket's `_id` is its lower boundary.
```

**$out** and **$merge** save the result as a collection. `$merge` updates what is there, so a nightly job can keep a summary fresh. MongoDB calls this an on-demand **materialised view**.

```js run
db.orders.aggregate([
  { $match: { status: { $ne: 'cancelled' } } },
  { $group: { _id: { $dateToString: { date: '$at', format: '%Y-%m' } }, orders: { $sum: 1 }, money: { $sum: '$paid.amount' } } },
  { $merge: { into: 'monthly' } }
])
db.monthly.find().sort({ _id: 1 })
```

```task
Put **orders** into buckets by **paid.amount** with boundaries **0, 500, 1000, 2500**, and in each give **n**, the number of orders.
--- starter
db.orders.aggregate([

])
--- answer
db.orders.aggregate([{ $bucket: { groupBy: '$paid.amount', boundaries: [0, 500, 1000, 2500], output: { n: { $sum: 1 } } } }])
--- hint
`groupBy: '$paid.amount'` and an `output` with `n`.
```

```recall
What does $facet do?
---
It runs several pipelines on the same input documents and returns one document with each result as an array.
```
```recall
$out or $merge?
---
$out replaces a whole collection with the result. $merge adds to or updates an existing one, document by document.
```
