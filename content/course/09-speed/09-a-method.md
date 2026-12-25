---
title: A method for slow queries
world: shop
minutes: 9
blurb: What to do on the day something is slow, in order.
---
1. **Find the query.** Slow query log, or the app's own timing. Do not guess.
2. **EXPLAIN it.** Look for `ALL` on a big table, a large `rows`, `Using filesort`, `Using temporary`.
3. **Ask for less.** Fewer columns, fewer rows, no `SELECT *`.
4. **Make conditions sargable.**
5. **Add or fix one index.** Equality, then sort or range, then columns to cover.
6. **Measure again**, with data of a realistic size.

## N + 1: the slow page with no slow query

Every query on the page is fast, but the page is slow. The code looks like this:

```js
const orders = await db.query('SELECT * FROM orders LIMIT 100')
for (const o of orders) {
  o.customer = await db.query('SELECT name FROM customers WHERE id = ?', [o.customer_id])
}
```

One query for the list and one for each row: 101 trips to the server. It is called the **N + 1 problem**, and ORMs create it silently. One join does it all:

```sql run
SELECT o.id, o.status, c.name
FROM orders o
JOIN customers c ON c.id = o.customer_id;
```

Or two queries, with the second using `IN (...)`.

## How MySQL joins

| Method | How | Good when |
|---|---|---|
| Nested loop with index | for each left row, look up the right by index | the right side has an index; few left rows |
| Hash join | build a hash of the small side, stream the big side | no useful index, `=` conditions |

So the first question for a slow join is: **is there an index on the column being joined?** InnoDB creates one for every foreign key by itself.

```quiz
A report joins orders to customers and groups by city. It reads the entire orders table each time, about ten million rows, and that is what the question needs. What helps?
- An index on city
- A summary table refreshed every hour *
- LIMIT
---
If the question truly needs every row, no index can save you. Work it out ahead of time and store the answer.
```
```quiz
You add an index and the query is still slow, and EXPLAIN shows it is not used. What do you check first?
- Whether the condition hides the column in a function or compares different types *
- Whether the disk is full
- Whether the index name is too long
---
Then check selectivity: perhaps the condition matches most of the table.
```

```task
Turn the N + 1 pattern into **one** query: for every **product**, show **name** and the number of different orders it appears in as **orders**, including products never ordered. Order by name.
--- starter
SELECT p.name
FROM products p
--- answer
SELECT p.name, COUNT(i.order_id) AS orders FROM products p LEFT JOIN order_items i ON i.product_id = p.id GROUP BY p.id ORDER BY p.name;
--- hint
`LEFT JOIN order_items`, group by product, count `i.order_id`.
```

```recall
What is the N + 1 problem?
---
One query fetches a list, then another runs for each item in it. Fix it with a join or a single IN query.
```
```recall
What are the steps for fixing a slow query?
---
Find it, EXPLAIN it, ask for less, make conditions sargable, add one fitting index, measure again.
```
```recall
When does MySQL use a hash join?
---
For equality joins without a usable index: it builds a hash table from the smaller input and probes it with the other.
```
