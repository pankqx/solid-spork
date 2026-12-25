---
title: Design patterns that last
db: mongo
world: blank
minutes: 10
blurb: Six shapes that solve most of the modelling problems you will meet.
---
**1. Extended reference.** Store the id and the two or three fields you always show. (You did this in level 11.)

**2. Subset.** Keep the newest ten reviews in the product, and the rest in their own collection. The page loads with one read.

**3. Computed.** Work out the total when it is written, not each time it is read.

```js run
db.films.insertOne({ _id: 1, title: 'Coconut Republic', ratings: { n: 0, sum: 0 } })
db.films.updateOne({ _id: 1 }, { $inc: { 'ratings.n': 1, 'ratings.sum': 9 } })
db.films.updateOne({ _id: 1 }, { $inc: { 'ratings.n': 1, 'ratings.sum': 6 } })
db.films.aggregate([{ $project: { title: 1, average: { $divide: ['$ratings.sum', '$ratings.n'] } } }])
```

**4. Bucket.** A sensor sends a value each minute. One document for each value is a lot of overhead. One document for each hour, with a list, is sixty times fewer:

```js run
db.temps.updateOne(
  { sensor: 'roof', hour: ISODate('2025-08-01T10:00:00Z') },
  { $push: { t: { m: 1, v: 31.2 } }, $inc: { n: 1, sum: 31.2 }, $max: { high: 31.2 } },
  { upsert: true }
)
db.temps.updateOne(
  { sensor: 'roof', hour: ISODate('2025-08-01T10:00:00Z') },
  { $push: { t: { m: 2, v: 31.6 } }, $inc: { n: 1, sum: 31.6 }, $max: { high: 31.6 } },
  { upsert: true }
)
db.temps.find()
```

MongoDB's **time series collections** do this for you behind the scenes.

**5. Attribute.** Products have many different properties, and you want to search them all with one index. Store them as a list of pairs: `specs: [{ k: 'ram', v: 8 }, { k: 'colour', v: 'teal' }]` with an index on `{ 'specs.k': 1, 'specs.v': 1 }`.

**6. Schema version.** Add `v: 2` to new documents. The app can read both shapes and upgrade old ones when it touches them. No big migration night.

```quiz
Which is the warning sign of a bad design?
- A list that grows for ever *
- A document with a nested object
- Two collections
---
Unbounded arrays make documents slow to load and move, and end at 16 MB. The others are normal.
```
```quiz
A leaderboard page adds up a million scores each time it opens. Which pattern helps?
- Attribute
- Computed: keep each player's total up to date as scores arrive *
- Schema version
---
Writes happen once per game, reads happen all day. Do the work on the side that happens less often.
```

```task
Use the computed pattern: with **one** upsert on collection **totals**, record a sale of **250** for the day **'2025-08-01'** (as `_id`): add 250 to **money**, 1 to **sales**, and keep the largest sale in **biggest**.
--- starter
db.totals.updateOne()
--- answer
db.totals.updateOne({ _id: '2025-08-01' }, { $inc: { money: 250, sales: 1 }, $max: { biggest: 250 } }, { upsert: true })
--- hint
`$inc` for the two sums, `$max` for the largest, and `upsert: true`.
```

```recall
What is the bucket pattern?
---
Group many small readings into one document per period or per fixed count, with running totals. Fewer documents and smaller indexes.
```
```recall
What is the computed pattern?
---
Keep a total or count up to date on each write, so that reads do not have to work it out.
```
```recall
What is an unbounded array, and why is it bad?
---
A list inside a document that can grow without limit. The document gets slower to read and write, and finally reaches 16 MB.
```
