---
title: Finding documents
db: mongo
world: films
minutes: 8
blurb: A filter is itself a document. Describe what you want, and MongoDB returns what looks like it.
---
```js run
db.films.find({ language: 'Kannada' })
```

Several fields mean AND:

```js run
db.films.find({ language: 'Kannada', year: 2024 })
```

The second argument is the **projection**: which fields to show. `1` means show, `0` means hide.

```js run
db.films.find({ year: 2024 }, { title: 1, rating: 1, _id: 0 })
```

`_id` comes along unless you turn it off. Apart from `_id`, you cannot mix 1s and 0s: either list what you want, or list what you do not.

Reach inside with a dot. The path must be in quotes:

```js run
db.films.find({ 'director.city': 'Mysuru' }, { title: 1, director: 1 })
```

```predict
Two filters that look the same. What does this one find?
---
db.films.find({ director: { city: 'Mysuru' } })
---
- The two films by Anitha Rao
- 0 *rows
- An error
---
Without the dot, you ask for a director that is **exactly** `{ city: 'Mysuru' }`, with nothing else in it. Hers also has a name. Even the order of the fields would have to match. Use dots.
```

Then sort, skip and limit, in a chain:

```js run
db.films.find({}, { title: 1, rating: 1 }).sort({ rating: -1 }).limit(3)
```

`1` is smallest first, `-1` is largest first. MongoDB always sorts before it limits, whatever order you write them in.

```task
Show only the **title** and **minutes** (no `_id`) of films in **Hindi**, longest first.
--- starter
db.films.find({ language: 'Hindi' })
--- answer
db.films.find({ language: 'Hindi' }, { title: 1, minutes: 1, _id: 0 }).sort({ minutes: -1 })
--- hint
The projection is the second argument: `{ title: 1, minutes: 1, _id: 0 }`.
```

```recall
Why write <code>'director.city': 'Mysuru'</code> and not <code>director: { city: 'Mysuru' }</code>?
---
The dotted form looks at one field inside. The second form matches only when the whole embedded document is exactly that, same fields in the same order.
```
```recall
What is a projection?
---
The second argument of find, which chooses the fields to return: 1 to include, 0 to exclude. Mixing them is allowed only for _id.
```
