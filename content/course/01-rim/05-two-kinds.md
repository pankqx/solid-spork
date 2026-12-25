---
title: Rows or documents?
db: mongo
world: films
minutes: 7
blurb: MySQL and MongoDB store the same facts in very different shapes.
---
This course teaches two databases because they think in two different ways.

In **MySQL**, a film and its actors would be split into tables: `films`, `actors`, and a third table to join them. Each fact has one home, and a query puts the pieces together.

In **MongoDB**, a film is one **document**, with its actors inside it. Run this.

```js run
db.films.findOne({ _id: 1 })
```

A document looks like JSON. It has **fields**, a field can hold a list (`genres`) or another document (`director`), and documents live in a **collection**. No one has to declare the shape in advance. Look at the odd one out:

```js run
db.films.findOne({ _id: 8 })
```

It has no `minutes` field at all, and MongoDB does not mind. That is freedom, and also a responsibility: nothing warns you if you spell a field wrong.

| MySQL | MongoDB |
|---|---|
| database | database |
| table | collection |
| row | document |
| column | field |
| primary key | `_id` |
| join | `$lookup`, or no need because it is embedded |

Neither is better. When data has many links and must always add up, such as money, marks or stock, rows are a natural fit. When you mostly load one whole thing at a time, and each one can look a little different, such as a product page or a user profile, documents are.

```quiz
A shop stores phones (with screen size) and shirts (with sleeve length) in one place. What suits that more naturally?
- A document per product, each with its own fields *
- One table with a column for every possible property
---
Products with different properties are a classic use of documents. A table can do it too, with a JSON column or extra tables, but it takes more care.
```

```task
Show the document of the film whose `_id` is `6`.
--- starter
db.films.findOne()
--- answer
db.films.findOne({ _id: 6 })
--- hint
Put `{ _id: 6 }` inside the brackets.
```

```recall
What are the MongoDB words for table, row and column?
---
Collection, document and field.
```
```recall
When do documents fit better than tables?
---
When you usually load one whole thing at a time and its shape varies: profiles, catalogues, posts with comments. Tables fit better when data has many links and must stay consistent across them.
```
