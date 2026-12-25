---
title: Embed or link?
db: mongo
world: bazaar
minutes: 11
blurb: The question at the heart of every MongoDB design.
---
In SQL you design from the **data**: normalise, then join as you need. In MongoDB you design from the **questions**: what does the app load together? Store that together.

**Embedded**: the related data is inside.

```js run
db.orders.findOne({ _id: 3 })
```

The items of an order are always read with the order, belong to nothing else, and there are only a few. One read brings everything.

**Linked** (also called referenced): store the other document's `_id`, as `user: 'u1'` does here.

| Ask | Embed | Link |
|---|---|---|
| Always read together? | yes | no |
| Shared by many parents? | no | yes |
| Can it grow without end? | no | yes |
| Changed often by itself? | no | yes |
| One to few, one to many, one to millions? | few | many and millions |

## One to millions

A log message belongs to a server, and a server has millions of messages. An array in the server document would pass 16 MB. So the **child** points to the parent: `{ server: 's1', text: '...' }`, with an index on `server`.

## A copy of a few fields

An order page shows the customer's name. Reading the user each time is a second query. So copy just what you need. This is the **extended reference** pattern:

```js run
db.orders.updateOne({ _id: 3 }, { $set: { user: { _id: 'u1', name: 'Nisha' } } })
db.orders.findOne({ _id: 3 })
```

If Nisha changes her name, old orders keep the old one. For an order that may even be right. For anything that must follow, you now have two places to update.

```quiz
A blog post has comments. Popular posts get fifty thousand. Where do the comments go?
- In an array inside the post
- In their own collection, each with the post's id, perhaps with the newest few copied into the post *
- In the user document
---
The array would grow without end. Keeping the newest ten inside the post for quick display, and the rest outside, is called the **subset** pattern.
```
```quiz
A person has at most three emergency contacts, always shown on their profile. What fits?
- Embed them *
- A contacts collection
---
Few, always read together, owned by one person. This is the perfect case for embedding.
```

```note
**One document is always changed all-or-nothing.** If the data that must change together lives in one document, you do not need a transaction. That is a strong reason to embed.
```

```task
Add the seller to product **3** as an extended reference: a field **seller** holding an object with **_id** `'s7'` and **name** `'Mysore Metals'`.
--- starter
db.products.updateOne()
--- answer
db.products.updateOne({ _id: 3 }, { $set: { seller: { _id: 's7', name: 'Mysore Metals' } } })
--- hint
`$set: { seller: { _id: ..., name: ... } }`
```

```recall
When should you embed?
---
When the data is read together with its parent, belongs only to it, and stays small. Bonus: updates to one document are atomic.
```
```recall
When should you link instead?
---
When it is shared by many parents, can grow without limit, or is often read or changed on its own.
```
```recall
What is the extended reference pattern?
---
Store the other document's id plus a copy of the few fields you always show, to save a second read. The copies must be kept up to date, or be allowed to grow old.
```
