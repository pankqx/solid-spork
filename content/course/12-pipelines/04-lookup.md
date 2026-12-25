---
title: Joining with $lookup
db: mongo
world: bazaar
minutes: 9
blurb: A left join whose matches arrive as a list.
---
```js run
db.orders.aggregate([
  { $match: { status: 'shipped' } },
  { $lookup: {
      from: 'users',
      localField: 'user',
      foreignField: '_id',
      as: 'who'
  } }
])
```

For each order, `$lookup` finds the users whose `_id` equals the order's `user`, and puts them in a **list** called `who`. Even one match is a list of one.

To flatten it, unwind it or take the first:

```js run
db.orders.aggregate([
  { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'who' } },
  { $set: { customer: { $first: '$who.name' } } },
  { $project: { customer: 1, status: 1 } }
])
```

```predict
Order 8 is from user 'u9', who does not exist. What happens to it in the $lookup?
---
db.orders.aggregate([
  { $match: { _id: 8 } },
  { $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'who' } }
])
---
- It is removed
- It stays, with an empty list *
- An error: broken link
---
It is a **left** join. Also notice that MongoDB let the broken link in. There are no foreign keys here. Your app, or a check like this, must look for orphans.
```

`$lookup` can carry its own pipeline, to filter and trim what it brings back:

```js run
db.users.aggregate([
  { $lookup: {
      from: 'orders', localField: '_id', foreignField: 'user', as: 'big',
      pipeline: [
        { $match: { 'paid.amount': { $gte: 1000 } } },
        { $project: { _id: 0, at: 1, 'paid.amount': 1 } }
      ]
  } },
  { $project: { name: 1, big: 1 } }
])
```

```note
Put an index on the `foreignField`, or each document searches the whole other collection. And if a page needs three `$lookup`s every time it loads, the data probably wants to be embedded, or it wants a relational database.
```

```task
Find the **orphans**: orders whose user does not exist. Return only **_id** and **user**.
--- starter
db.orders.aggregate([

])
--- answer
db.orders.aggregate([{ $lookup: { from: 'users', localField: 'user', foreignField: '_id', as: 'who' } }, { $match: { who: { $size: 0 } } }, { $project: { user: 1 } }])
--- hint
After the lookup, keep those where the list has `$size: 0`.
```

```recall
What kind of join is $lookup, and what does it return?
---
A left outer join. It adds an array with all matching documents from the other collection, empty if there are none.
```
```recall
Does MongoDB check that a referenced _id exists?
---
No. There are no foreign keys, so your application must keep links valid.
```
