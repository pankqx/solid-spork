---
title: Finding and updating documents
db: mongo
---
## Long and loved | easy | films
```task
Find films of **120 minutes or more** with a **rating above 8**. Show **title** and **rating** without `_id`, best first.
--- answer
db.films.find({ minutes: { $gte: 120 }, rating: { $gt: 8 } }, { _id: 0, title: 1, rating: 1 }).sort({ rating: -1 })
--- hint
A filter, a projection, a sort.
--- also
db.films.insertOne({ _id: 20, title: 'Edge', minutes: 120, rating: 8 }); db.films.insertOne({ _id: 21, title: 'In', minutes: 120, rating: 8.05 })
```
## Not yet rated | easy | films
```task
Find films whose **rating is null or missing**. Show **title** only (with `_id`).
--- answer
db.films.find({ rating: null }, { title: 1 })
--- hint
One small filter covers both cases.
--- also
db.films.insertOne({ _id: 20, title: 'No field' }); db.films.insertOne({ _id: 21, title: 'Zero', rating: 0 })
```
## Two genres | easy | films
```task
Find films that are **both** `drama` **and** `family`, or are in the genre `mystery`. Show **title** and **genres** without `_id`, sorted by title.
--- answer
db.films.find({ $or: [{ genres: { $all: ['drama', 'family'] } }, { genres: 'mystery' }] }, { _id: 0, title: 1, genres: 1 }).sort({ title: 1 })
--- hint
`$or` with `$all` on one side.
--- also
db.films.insertOne({ _id: 20, title: 'Fam', genres: ['family'] })
```
## One address, two conditions | medium | bazaar
```task
Find users with an address that is labelled **'home'** and whose **own** pin is **below 570002**. Show **name** without `_id`, sorted by name.
--- answer
db.users.find({ addresses: { $elemMatch: { label: 'home', pin: { $lt: 570002 } } } }, { _id: 0, name: 1 }).sort({ name: 1 })
--- hint
Both conditions must hold for the same element.
--- also
db.users.insertOne({ _id: 'x', name: 'Trap', addresses: [{ label: 'home', pin: 700000 }, { label: 'work', pin: 100 }] })
```
## Restock | medium | bazaar
```task
For all products with **stock below 10**: set **stock** to **25**, add the tag **'restocked'** (only if it is not there), and remove the field **specs**.
--- answer
db.products.updateMany({ stock: { $lt: 10 } }, { $set: { stock: 25 }, $addToSet: { tags: 'restocked' }, $unset: { specs: '' } })
--- hint
Three operators in one update: `$set`, `$addToSet`, `$unset`.
--- also
db.products.insertOne({ _id: 30, stock: 1, tags: ['restocked'], specs: 1 })
```
## Fix one line | medium | bazaar
```task
In order **5**, the item for product **4** should have **qty 1**, not 2. Change only that, with one `updateOne`.
--- answer
db.orders.updateOne({ _id: 5, 'items.product': 4 }, { $set: { 'items.$.qty': 1 } })
--- hint
Find the element in the filter, then use `$`.
```
