---
title: Indexes on several columns
world: rides
setup: |
  CREATE INDEX city_status_fare ON rides (city, status, fare);
minutes: 11
blurb: Think of a phone book: sorted by surname, then by first name.
---
An index on `(city, status, fare)` is sorted by city; inside each city by status; inside each status by fare.

A phone book finds "Rao, Asha" fast, and all the Raos fast. It is useless for finding everyone called Asha. That is the **leftmost prefix rule**: an index can be used for its first column, its first two, its first three, and so on, but you cannot skip one.

| Condition | Uses the index? |
|---|---|
| `city = 'Kochi'` | yes, first part |
| `city = 'Kochi' AND status = 'booked'` | yes, two parts |
| `city = 'Kochi' AND status = 'booked' AND fare > 500` | yes, all three |
| `status = 'booked'` | **no**, city is skipped |
| `city = 'Kochi' AND fare > 500` | only the city part |

```sql run
EXPLAIN SELECT * FROM rides WHERE city = 'Kochi' AND status = 'booked' AND fare > 500;
```
```sql run
EXPLAIN SELECT * FROM rides WHERE status = 'booked' AND fare > 500;
```

Look at `key_len` too. It tells you how many bytes of the index were used, so you can see whether all the parts helped.

```predict
Does the order of conditions in WHERE matter?
---
EXPLAIN SELECT * FROM rides WHERE status = 'booked' AND city = 'Kochi';
---
- Yes, status is first, so the index cannot be used
- No, MySQL sorts that out *
---
The order in the **index** matters. The order in the **query** does not.
```

## Equality first, then range

After a range, the later columns are no longer in one sorted run. So put columns compared with `=` first and the range column last.

For `WHERE city = ? AND fare > ? AND status = ?`, the index (city, status, fare) narrows by all three. The index (city, fare, status) can use only city and fare.

```quiz
Your app runs `WHERE shop_id = ? AND created_at > ?` all day. Which index?
- (created_at, shop_id)
- (shop_id, created_at) *
- Two separate indexes
---
Equality first, range last. With two separate indexes MySQL usually picks one of them and filters the rest by hand.
```

```note
An index on (a, b) already serves searches on (a). A separate index on (a) is wasted.
```

```task
The support team often runs the query in the starter. Create an index named **support** that lets MySQL use **both** conditions, with the best column order, then run the EXPLAIN again.
--- starter
EXPLAIN SELECT * FROM rides WHERE rider_id = 40 AND booked_at >= '2025-06-01';
--- answer
CREATE INDEX support ON rides (rider_id, booked_at); EXPLAIN SELECT * FROM rides WHERE rider_id = 40 AND booked_at >= '2025-06-01';
--- hint
Which condition is an equality, and which is a range?
```

```recall
What is the leftmost prefix rule?
---
A composite index can be used only from its first column onwards without skipping. (a, b, c) helps with a; a and b; or a, b and c, but not with b alone.
```
```recall
In what order should columns go in a composite index?
---
Columns tested with = first, then the one used for sorting or a range.
```
