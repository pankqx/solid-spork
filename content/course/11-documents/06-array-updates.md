---
title: Changing lists
db: mongo
world: bazaar
minutes: 9
blurb: Push, pull, and pointing at one element among many.
---
| Operator | Does |
|---|---|
| `$push` | add to the end |
| `$addToSet` | add, unless it is already there |
| `$pull` | remove every element that matches |
| `$pop` | remove the last (`1`) or the first (`-1`) |

```js run
db.products.updateOne({ _id: 1 }, { $push: { tags: 'morning' } })
db.products.updateOne({ _id: 1 }, { $addToSet: { tags: 'drink' } })
db.products.updateOne({ _id: 1 }, { $pull: { tags: 'south' } })
db.products.findOne({ _id: 1 }).tags
```

`$push` has helpers. This keeps only the latest three, which is how you store "recently viewed":

```js run
db.users.updateOne({ _id: 'u2' }, { $push: { seen: { $each: [4, 7, 1, 3], $slice: -3 } } })
db.users.findOne({ _id: 'u2' }).seen
```

## Which element?

To change **one** element, find it in the filter and use `$` for its place:

```js run
db.orders.updateOne({ _id: 1, 'items.product': 5 }, { $set: { 'items.$.qty': 6 } })
db.orders.findOne({ _id: 1 }).items
```

For **all**, use `$[]`. For **some**, name a condition and pass `arrayFilters`:

```js run
db.orders.updateOne(
  { _id: 1 },
  { $mul: { 'items.$[big].price': 0.9 } },
  { arrayFilters: [{ 'big.price': { $gt: 200 } }] }
)
db.orders.findOne({ _id: 1 }).items
```

```predict
Product 5 is tagged festival and gift. What is the list afterwards?
---
db.products.updateOne({ _id: 5 }, { $push: { tags: ['new', 'hot'] } })
db.products.findOne({ _id: 5 }).tags.length
---
- 4
- 3 *value
- 2
---
`$push` adds **one** element, and that element is a list: `['festival', 'gift', ['new', 'hot']]`. To add two elements use `{ $each: ['new', 'hot'] }`.
```

```task
User **u1** has moved office. In her addresses, set the **pin** of the one labelled **'work'** to **560037**.
--- starter
db.users.updateOne()
--- answer
db.users.updateOne({ _id: 'u1', 'addresses.label': 'work' }, { $set: { 'addresses.$.pin': 560037 } })
--- hint
Put `'addresses.label': 'work'` in the filter, so that `$` knows which element.
```

```recall
$push or $addToSet?
---
$push always adds. $addToSet adds only if an equal element is not already in the array.
```
```recall
What do $, $[] and $[name] mean in an update path?
---
$ is the first element that matched the filter, $[] is every element, and $[name] is every element that fits the condition of that name in arrayFilters.
```
