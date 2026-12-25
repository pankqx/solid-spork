---
title: Opening up lists with $unwind
db: mongo
world: bazaar
minutes: 8
blurb: One document with three items becomes three documents with one.
---
Which product sold the most? The items are inside the orders, in a list. `$unwind` opens it.

```js run
db.orders.aggregate([
  { $match: { _id: 1 } },
  { $unwind: '$items' }
])
```

Order 1 had two items, so it became two documents. Everything else is repeated in each. Now you can group by product:

```js run
db.orders.aggregate([
  { $unwind: '$items' },
  { $group: {
      _id: '$items.product',
      units: { $sum: '$items.qty' },
      money: { $sum: { $multiply: ['$items.qty', '$items.price'] } }
  } },
  { $sort: { money: -1 } }
])
```

Take this one **stage by stage**. Unwind, group, sort: this is the shape of most reports on embedded lists.

```predict
Zoya has an empty list of addresses. There are 5 users and 5 addresses in all. How many documents come out?
---
db.users.aggregate([{ $unwind: '$addresses' }])
---
- 6, with Zoya once
- 5 *rows
- 25
---
A document with an empty or missing list **disappears**. To keep it, write `{ $unwind: { path: '$addresses', preserveNullAndEmptyArrays: true } }`. It is the LEFT JOIN of lists.
```

```trap
After `$unwind`, fields of the order are repeated once per item. Adding up `$paid.amount` now would count it several times: the same fan-out you met with SQL joins.
```

```task
For each **tag** used in `products`, count the products as **n**, sorted by **n** (largest first), then by tag.
--- starter
db.products.aggregate([

])
--- answer
db.products.aggregate([{ $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }])
--- hint
Unwind `$tags`, group by it, sort.
```

```recall
What does $unwind do?
---
It outputs one document for each element of an array, with the array replaced by that element.
```
```recall
What happens to documents with an empty array in $unwind, and how do you keep them?
---
They are dropped. Set <code>preserveNullAndEmptyArrays: true</code> to keep them.
```
