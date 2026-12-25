---
title: Pipelines
db: mongo
---
## Votes by language | easy | films
```task
For each **language**, add up **votes** as **votes**, and sort by votes, largest first.
--- answer
db.films.aggregate([{ $group: { _id: '$language', votes: { $sum: '$votes' } } }, { $sort: { votes: -1 } }])
--- hint
`$group` with `$sum: '$votes'`.
--- also
db.films.insertOne({ _id: 20, language: 'Tamil', votes: 90000 })
```
## Busy actors | medium | films
```task
Find actors who appear in **more than one** film. Give **_id** as the name, **films** as the number, and **earned** as the sum of their fees. Sort by earned, largest first, then by `_id`.
--- answer
db.films.aggregate([{ $unwind: '$cast' }, { $group: { _id: '$cast.name', films: { $sum: 1 }, earned: { $sum: '$cast.fee' } } }, { $match: { films: { $gt: 1 } } }, { $sort: { earned: -1, _id: 1 } }])
--- hint
Unwind the cast, group by name, then match on the count.
--- also
db.films.insertOne({ _id: 20, cast: [{ name: 'Lorna', role: 'lead', fee: 500 }] })
```
## Names, not numbers | medium | films
```task
For each **theatre** show **name** and **titles**: the list of titles of the films it is showing, without `_id`. Sort by name.
--- answer
db.theatres.aggregate([{ $lookup: { from: 'films', localField: 'showing', foreignField: '_id', as: 'f' } }, { $sort: { name: 1 } }, { $project: { _id: 0, name: 1, titles: '$f.title' } }])
--- hint
`$lookup` works when `localField` is a list.
--- hint
`'$f.title'` picks the title out of every element.
--- also
db.theatres.insertOne({ _id: 'T9', name: 'Aruna', showing: [1, 2] })
```
## Best seller by category | hard | bazaar
```task
Not counting **cancelled** orders, find for each product **category** the product with the most units sold. Give **_id** as the category, **name** and **units**. Sort by category.
--- answer
db.orders.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $unwind: '$items' }, { $group: { _id: '$items.product', units: { $sum: '$items.qty' } } }, { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'p' } }, { $unwind: '$p' }, { $sort: { units: -1, _id: 1 } }, { $group: { _id: '$p.category', name: { $first: '$p.name' }, units: { $first: '$units' } } }, { $sort: { _id: 1 } }])
--- hint
Units per product first, then look up the product, then sort, and take the `$first` of each category.
```
## Wrong totals | medium | bazaar
```task
Find orders where **paid.amount** differs from the sum of `qty * price` of the items. Give **_id**, **should** (the sum) and **was** (the amount paid). Sort by `_id`.
--- answer
db.orders.aggregate([{ $set: { should: { $sum: { $map: { input: '$items', as: 'i', in: { $multiply: ['$$i.qty', '$$i.price'] } } } } } }, { $match: { $expr: { $ne: ['$should', '$paid.amount'] } } }, { $project: { should: 1, was: '$paid.amount' } }, { $sort: { _id: 1 } }])
--- hint
`$sum` over a `$map` gives the total without unwinding.
--- hint
Compare two fields with `$expr`.
--- also
db.orders.insertOne({ _id: 50, status: 'placed', items: [{ product: 1, qty: 2, price: 5 }], paid: { by: 'upi', amount: 11 } })
```
## Month by month | hard | bazaar
```task
For orders that are not **cancelled**, give for each month **_id** as `'YYYY-MM'`, **money** (sum of `paid.amount`), and **grew**: the difference from the month before (0 for the first). Sort by month.
--- answer
db.orders.aggregate([{ $match: { status: { $ne: 'cancelled' } } }, { $group: { _id: { $dateToString: { date: '$at', format: '%Y-%m' } }, money: { $sum: '$paid.amount' } } }, { $setWindowFields: { sortBy: { _id: 1 }, output: { prev: { $shift: { output: '$money', by: -1, default: null } } } } }, { $project: { money: 1, grew: { $subtract: ['$money', { $ifNull: ['$prev', '$money'] }] } } }, { $sort: { _id: 1 } }])
--- hint
`$shift` with `by: -1` brings the previous month beside this one.
--- also
db.orders.insertOne({ _id: 50, at: ISODate('2025-07-01'), status: 'placed', items: [], paid: { by: 'upi', amount: 11 } })
```
