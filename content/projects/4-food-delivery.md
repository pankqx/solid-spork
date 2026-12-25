---
title: A food delivery backend
db: mongo
world: blank
minutes: 90
blurb: Model it for the screens it must serve, keep it correct, and make it fast. Uses levels 11 and 12.
---
Start from the screens, not from the entities.

1. **Restaurant page**: name, rating, and the menu.
2. **Order tracking**: the items, the status, and who is bringing it.
3. **Restaurant dashboard**: today's orders and best sellers.

The menu belongs to one restaurant, is read with it, and is short: **embed** it. An order is read whole: embed its items, with the price of that day. Orders grow without end: their own collection.

```task menu
Insert two restaurants into **restaurants**:

- `_id: 'r1'`, name `'Shetty Lunch Home'`, city `'Mangaluru'`, ratings `{ n: 0, sum: 0 }`, menu with `{ dish: 'Neer dosa', price: 60 }` and `{ dish: 'Fish curry', price: 180 }`
- `_id: 'r2'`, name `'Iyer Mess'`, city `'Bengaluru'`, ratings `{ n: 0, sum: 0 }`, menu with `{ dish: 'Meals', price: 120 }`
--- answer
db.restaurants.insertMany([{ _id: 'r1', name: 'Shetty Lunch Home', city: 'Mangaluru', ratings: { n: 0, sum: 0 }, menu: [{ dish: 'Neer dosa', price: 60 }, { dish: 'Fish curry', price: 180 }] }, { _id: 'r2', name: 'Iyer Mess', city: 'Bengaluru', ratings: { n: 0, sum: 0 }, menu: [{ dish: 'Meals', price: 120 }] }])
--- hint
`insertMany` with a list of two documents.
```

```task price
Fish curry at **r1** now costs **200**. Change only that dish, with one `updateOne`. Then add `{ dish: 'Buns', price: 35 }` to the same menu.
--- answer
db.restaurants.updateOne({ _id: 'r1', 'menu.dish': 'Fish curry' }, { $set: { 'menu.$.price': 200 } })
db.restaurants.updateOne({ _id: 'r1' }, { $push: { menu: { dish: 'Buns', price: 35 } } })
--- hint
Find the dish in the filter and use the positional `$`.
```

```task orders
Insert four orders into **orders**. Each has `_id`, `restaurant`, `user`, `at`, `status` and `items`:

- 1, r1, asha, 2025-09-01T12:00:00Z, delivered, 2 × Neer dosa at 60 and 1 × Fish curry at 200
- 2, r1, ravi, 2025-09-01T13:00:00Z, placed, 1 × Fish curry at 200
- 3, r2, asha, 2025-09-01T13:30:00Z, placed, 3 × Meals at 120
- 4, r1, meera, 2025-09-02T12:00:00Z, cancelled, 5 × Buns at 35

Items look like `{ dish: 'Neer dosa', qty: 2, price: 60 }`.
--- answer
db.orders.insertMany([{ _id: 1, restaurant: 'r1', user: 'asha', at: ISODate('2025-09-01T12:00:00Z'), status: 'delivered', items: [{ dish: 'Neer dosa', qty: 2, price: 60 }, { dish: 'Fish curry', qty: 1, price: 200 }] }, { _id: 2, restaurant: 'r1', user: 'ravi', at: ISODate('2025-09-01T13:00:00Z'), status: 'placed', items: [{ dish: 'Fish curry', qty: 1, price: 200 }] }, { _id: 3, restaurant: 'r2', user: 'asha', at: ISODate('2025-09-01T13:30:00Z'), status: 'placed', items: [{ dish: 'Meals', qty: 3, price: 120 }] }, { _id: 4, restaurant: 'r1', user: 'meera', at: ISODate('2025-09-02T12:00:00Z'), status: 'cancelled', items: [{ dish: 'Buns', qty: 5, price: 35 }] }])
--- hint
Use `ISODate('2025-09-01T12:00:00Z')` for the times.
```

```task rider
Rider **Kiran** is free. With **one** `findOneAndUpdate`, give him the **oldest** order that is still `placed`: set `status` to `'on the way'` and `rider` to `'Kiran'`, and return the order **after** the change.
--- answer
db.orders.findOneAndUpdate({ status: 'placed' }, { $set: { status: 'on the way', rider: 'Kiran' } }, { sort: { at: 1 }, returnDocument: 'after' })
--- hint
Sort by `at` in the options, with `returnDocument: 'after'`.
--- must
findOneAndUpdate
--- why
Two riders asking at the same moment can never get the same order, because finding and changing are one step.
```

```task rate
Asha gives **r1** a **5** and Ravi gives it a **4**. Use the **computed** pattern: two updates that keep `ratings.n` and `ratings.sum` up to date.
--- answer
db.restaurants.updateOne({ _id: 'r1' }, { $inc: { 'ratings.n': 1, 'ratings.sum': 5 } })
db.restaurants.updateOne({ _id: 'r1' }, { $inc: { 'ratings.n': 1, 'ratings.sum': 4 } })
--- hint
`$inc: { 'ratings.n': 1, 'ratings.sum': 5 }`
```

```task best
**Dashboard.** For restaurant **r1**, not counting cancelled orders, show each **dish** as `_id` with **sold** and **money**, best earner first.
--- answer
db.orders.aggregate([{ $match: { restaurant: 'r1', status: { $ne: 'cancelled' } } }, { $unwind: '$items' }, { $group: { _id: '$items.dish', sold: { $sum: '$items.qty' }, money: { $sum: { $multiply: ['$items.qty', '$items.price'] } } } }, { $sort: { money: -1 } }])
--- hint
Match, unwind, group, sort.
```

```task index
The dashboard always asks for one restaurant's orders, newest first, and the riders' queue looks only at `placed` orders by time. Create **both** indexes: `{ restaurant: 1, at: -1 }`, and a **partial** index on `{ at: 1 }` for documents whose status is `'placed'`.
--- answer
db.orders.createIndex({ restaurant: 1, at: -1 })
db.orders.createIndex({ at: 1 }, { partialFilterExpression: { status: 'placed' } })
--- hint
The second one needs the option `partialFilterExpression: { status: 'placed' }`.
--- why
The queue holds a handful of placed orders among millions of delivered ones. The partial index contains only that handful.
```

That is the core of a real product. Next steps for your own machine: an Express or FastAPI server in front of it, a validator on `orders`, and a map query with a `2dsphere` index for "restaurants near me".
