---
title: Documents and their types
db: mongo
world: films
minutes: 8
blurb: JSON on the screen, BSON on the disk.
---
A MongoDB **document** looks like JSON. Inside, it is stored as **BSON**, a binary form with more types: real dates, 32 and 64-bit integers, exact decimals, and `ObjectId`.

```js run
db.films.findOne({ _id: 3 })
```

Every document has an `_id`, unique in its collection. If you do not give one, MongoDB makes an `ObjectId`:

```js run
db.notes.insertOne({ text: 'Buy coffee', at: new Date() })
db.notes.find()
```

An ObjectId is 12 bytes: 4 of time, 5 random, 3 counting up. So it is unique without asking a central server, and ids sort roughly by when they were made. You can even read the time back:

```js run
ObjectId('65a1f0000000000000000001').getTimestamp()
```

There was no `notes` collection until we inserted. MongoDB made it on the way.

| Type | Written | Note |
|---|---|---|
| String | `'text'` | always UTF-8 |
| Number | `42`, `3.14` | double, or int32 when it fits in mongosh |
| Exact decimal | `NumberDecimal('19.99')` | for money |
| Date | `ISODate('2025-08-01')` | milliseconds, in UTC |
| Boolean, null | `true`, `null` | |
| Array, object | `[1, 2]`, `{ a: 1 }` | can be nested |

```quiz
How large can one document be?
- 1 MB
- 16 MB *
- No limit
---
16 MB is a lot of text. If a document could grow without end, such as a post with all its comments for ever, that is a design problem. You will meet the cure soon.
```

```trap
Dates stored as text, such as `'01/08/2025'`, cannot be sorted, compared or grouped by month. Store a real date.
```

```task
Insert one document into a new collection called **shelves** with **name** `'top'`, **books** a list holding `'Emma'` and `'Dune'`, and **size** an object with **w** 80 and **h** 30.
--- starter
db.shelves.insertOne()
--- answer
db.shelves.insertOne({ name: 'top', books: ['Emma', 'Dune'], size: { w: 80, h: 30 } })
--- hint
Lists use `[ ]`, objects use `{ }`.
```

```recall
What is BSON?
---
Binary JSON: the format MongoDB stores and sends. It adds types that JSON lacks, such as dates, ObjectId, integers and Decimal128.
```
```recall
What is inside an ObjectId?
---
A 4-byte timestamp, 5 random bytes and a 3-byte counter. Unique without coordination, and roughly ordered by time.
```
```recall
What is the maximum size of a MongoDB document?
---
16 MB.
```
