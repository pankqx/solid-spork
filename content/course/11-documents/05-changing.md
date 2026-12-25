---
title: Inserting and updating
db: mongo
world: bazaar
minutes: 9
blurb: You do not send back the whole document. You send instructions.
---
```js run
db.products.insertMany([
  { _id: 9, name: 'Mango pickle', category: 'grocery', price: 210, stock: 18, tags: ['south'] },
  { _id: 10, name: 'Brass bell', category: 'home', price: 340, stock: 7, tags: ['gift'] }
])
```

To change one, give a filter and an **update operator**:

```js run
db.products.updateOne({ _id: 9 }, { $set: { price: 225 }, $inc: { stock: -1 } })
db.products.findOne({ _id: 9 })
```

The reply says how many matched and how many really changed. Read it, every time.

| Operator | Does |
|---|---|
| `$set` | set a field, or create it |
| `$unset` | remove a field |
| `$inc`, `$mul` | add to a number, multiply it |
| `$min`, `$max` | change only if the new value is lower, higher |
| `$rename` | rename a field |
| `$currentDate` | set to now |

`$inc` happens inside the server in one step. Two buyers at the same moment both count, and there is no lost update.

```predict
Harish has no phone. What does this do?
---
db.users.updateMany({ city: 'Bengaluru' }, { $set: { 'contact.phone': '080-000' } })
db.users.findOne({ _id: 'u4' }).contact.phone
---
- Fails, because contact does not exist
- '080-000' *value
- null
---
`$set` with a dotted path creates whatever is missing on the way. That is convenient, and also why a typing mistake silently makes a new field.
```

`updateOne` changes the first match, `updateMany` all of them. `replaceOne` swaps the whole document except `_id`:

```js run error
db.products.updateOne({ _id: 9 }, { price: 99 })
```

Without an operator, `updateOne` refuses. It protects you from wiping the other fields by accident.

```task
For every product in **grocery** with a **price below 400**: add **10** to the price, and set **sale** to `true`.
--- starter
db.products.updateOne()
--- answer
db.products.updateMany({ category: 'grocery', price: { $lt: 400 } }, { $inc: { price: 10 }, $set: { sale: true } })
--- hint
Several documents: `updateMany`. Two operators can go in the same update.
```

```recall
Why use $inc instead of reading, adding and writing back?
---
It is atomic: the server does it in one step, so simultaneous updates are never lost.
```
```recall
updateOne or replaceOne: what is the difference?
---
updateOne changes the fields named by its operators and keeps the rest. replaceOne replaces the whole document except _id.
```
