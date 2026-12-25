---
title: Transactions in MongoDB
db: mongo
world: blank
minutes: 8
blurb: One document is always safe. More than one needs a word with the server.
---
A write to **one document** is atomic, however many fields and lists it changes. Nobody ever sees half of it. A good design uses that.

When two documents must change together, since version 4.0 there are transactions:

```js run
db.accounts.insertMany([{ _id: 'asha', balance: 500 }, { _id: 'ravi', balance: 100 }])

const session = db.getMongo().startSession()
session.startTransaction()
db.accounts.updateOne({ _id: 'asha' }, { $inc: { balance: -200 } })
db.accounts.updateOne({ _id: 'ravi' }, { $inc: { balance: 200 } })
session.commitTransaction()
db.accounts.find()
```

```js run
session.startTransaction()
db.accounts.updateMany({}, { $set: { balance: 0 } })
session.abortTransaction()
db.accounts.find()
```

On a real server they need a **replica set** or a sharded cluster, not a single stand-alone server, and every operation must be given the session. In Node it looks like this, and `withTransaction` retries by itself when there is a conflict:

```js
await client.withSession((session) =>
  session.withTransaction(async () => {
    await accounts.updateOne({ _id: 'asha' }, { $inc: { balance: -200 } }, { session })
    await accounts.updateOne({ _id: 'ravi' }, { $inc: { balance: 200 } }, { session })
  }))
```

If two transactions write to the same document, the second gets a **write conflict** at once instead of waiting for a lock.

```quiz
You need a transaction on almost every request. What does that suggest?
- MongoDB is broken
- The data that changes together should live in one document, or in a relational database *
- You need more servers
---
Transactions cost speed and have a 60-second limit by default. In MongoDB they are for the exceptions.
```

```task
Withdraw safely **without** a transaction. In the starter Asha has 500. Write **one** `updateOne` that takes **300** from her, but only if her balance is **at least 300**.
--- starter
db.accounts.insertOne({ _id: 'asha', balance: 500 })
--- answer
db.accounts.insertOne({ _id: 'asha', balance: 500 })
db.accounts.updateOne({ _id: 'asha', balance: { $gte: 300 } }, { $inc: { balance: -300 } })
--- hint
Put the check in the filter: `balance: { $gte: 300 }`.
```

```recall
What is always atomic in MongoDB, without a transaction?
---
Any write to a single document, including everything nested inside it.
```
```recall
What do multi-document transactions need on a real server?
---
A replica set or sharded cluster, and every operation must be passed the session.
```
