---
title: Comparing and combining
db: mongo
world: films
minutes: 9
blurb: Everything WHERE can do, spelled with dollar signs.
---
| SQL | MongoDB |
|---|---|
| `year > 2020` | `{ year: { $gt: 2020 } }` |
| `year >= 2020 AND year < 2023` | `{ year: { $gte: 2020, $lt: 2023 } }` |
| `year <> 2020` | `{ year: { $ne: 2020 } }` |
| `lang IN (...)` | `{ lang: { $in: [...] } }` |
| `a OR b` | `{ $or: [ {...}, {...} ] }` |
| `NOT` | `$not`, `$nor` |
| `LIKE 'The%'` | `{ title: /^The/ }` |

```js run
db.films.find(
  { year: { $gte: 2020, $lt: 2024 }, $or: [{ rating: { $gt: 8 } }, { votes: { $gt: 10000 } }] },
  { title: 1, year: 1, rating: 1, votes: 1 }
)
```

Unlike MySQL, text comparison here **cares about capitals**. `/^the/i` with an `i` ignores them.

## Missing and null

```predict
Untitled Draft has `rating: null` and no `minutes` at all. How many films does this find?
---
db.films.find({ minutes: null })
---
- 0
- 1 *rows
- 8
---
`{ field: null }` matches when the field is null **or missing**. To ask whether it is there at all, use `{ minutes: { $exists: false } }`.
```

And here MongoDB differs from SQL again:

```js run
db.films.find({ rating: { $ne: 9 } }, { title: 1, rating: 1 })
```

The film with no rating is included. In MongoDB null is an ordinary value, and it is certainly not 9. There is no three-valued logic here.

## Types matter

`{ year: '2024' }` finds nothing, because the text `'2024'` is not the number 2024. A comparison looks only at values of its own type.

```js run
db.films.find({ rating: { $type: 'number' } }).count()
```

## Comparing two fields

Use `$expr`, with field names as `'$name'`:

```js run
db.films.find({ $expr: { $gt: ['$votes', { $multiply: ['$minutes', 100] }] } }, { title: 1, votes: 1, minutes: 1 })
```

```task
Find films that are **not in Hindi or Telugu**, have a rating of **7.5 or more**, and are **longer than 100 minutes**. Show **title** and **rating** (with `_id`).
--- starter
db.films.find({ })
--- answer
db.films.find({ language: { $nin: ['Hindi', 'Telugu'] }, rating: { $gte: 7.5 }, minutes: { $gt: 100 } }, { title: 1, rating: 1 })
--- hint
"Not one of" is `$nin`.
```

```recall
What does <code>{ x: null }</code> match in MongoDB?
---
Documents where x is null and documents where x is missing. Use $exists to tell them apart.
```
```recall
A document has no rating. Does it match <code>{ rating: { $ne: 9 } }</code>?
---
Yes. A missing field is not equal to 9. In SQL, <code>rating &lt;&gt; 9</code> would drop a NULL.
```
