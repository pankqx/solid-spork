---
title: Searching inside lists
db: mongo
world: films
minutes: 10
blurb: The part of MongoDB people get wrong most often. Slow down here.
---
A filter on an array field matches if **any element** matches.

```js run
db.films.find({ genres: 'drama' }, { title: 1, genres: 1 })
```

You did not need to say it is a list. For the whole list exactly, give a list: `{ genres: ['drama'] }` finds films that are drama **and nothing else**.

- `{ genres: { $all: ['drama', 'comedy'] } }`: has both, in any order.
- `{ genres: { $size: 2 } }`: has exactly two.
- `{ 'cast.0.name': 'Dev' }`: the first actor is Dev.

## Lists of documents

```js run
db.films.find({ 'cast.name': 'Isha' }, { title: 1, 'cast.name': 1, 'cast.role': 1 })
```

Now the trap. We want films in which **Isha has a cameo**.

```predict
How many films does this find? Look at the cast of each film beside you.
---
db.films.find({ 'cast.name': 'Isha', 'cast.role': 'lead' }, { title: 1, cast: 1 })
---
- Films where Isha is a lead: 2
- 3 *rows
- 1
---
Each condition may be met by a **different** element. In Coconut Republic Basil is the lead and Isha has a cameo. One element matches the name, another matches the role, and the film gets through.
```

`$elemMatch` demands that **one** element meets **all** the conditions:

```js run
db.films.find({ cast: { $elemMatch: { name: 'Isha', role: 'lead' } } }, { title: 1, cast: 1 })
```

The same thing happens with numbers. `{ fees: { $gt: 20, $lt: 30 } }` matches `[5, 100]`: 100 is above 20, and 5 is below 30.

Rule: **two or more conditions on elements of a list need `$elemMatch`.**

## Showing only the part that matched

```js run
db.films.find({ 'cast.name': 'Isha' }, { title: 1, 'cast.$': 1 })
```

`$` stands for the first element that matched.

```task
Find films where **some single actor** was paid **more than 40** and is **not a lead**. Show **title** only (with `_id`).
--- starter
db.films.find({ 'cast.fee': { $gt: 40 }, 'cast.role': { $ne: 'lead' } }, { title: 1 })
--- answer
db.films.find({ cast: { $elemMatch: { fee: { $gt: 40 }, role: { $ne: 'lead' } } } }, { title: 1 })
--- hint
Both conditions are about the same actor, so put them inside `$elemMatch`.
```

```recall
When do you need $elemMatch?
---
When a single array element must satisfy two or more conditions. Without it, different elements may satisfy different conditions.
```
```recall
How does <code>{ tags: 'a' }</code> differ from <code>{ tags: ['a'] }</code>?
---
The first matches any document whose tags contain 'a'. The second matches only when tags is exactly ['a'].
```
