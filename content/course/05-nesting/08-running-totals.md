---
title: Running totals and frames
world: league
minutes: 9
blurb: Give a window an order, and it starts to remember what came before.
---
Add `ORDER BY` inside `OVER` and the sum grows row by row.

```sql run
SELECT match_id, runs,
  SUM(runs) OVER (ORDER BY match_id) AS so_far
FROM innings
WHERE player_id = 4;
```

Each row now sees only the rows up to itself. That set is called the **frame**. You can set it yourself:

```sql run
SELECT match_id, player_id, runs,
  AVG(runs) OVER (ORDER BY match_id, player_id ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS last_three
FROM innings
WHERE player_id IN (1, 4, 10);
```

That is a **moving average**, which smooths out a jumpy line.

| Frame | Sees |
|---|---|
| `ROWS UNBOUNDED PRECEDING` | the start up to here |
| `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` | the last seven rows |
| `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING` | the whole partition |

```predict
Match 5 has two innings of 50. What are the running totals for the scores 11, 50, 50 when ordered by runs?
---
SELECT runs, SUM(runs) OVER (ORDER BY runs) AS total
FROM innings WHERE match_id = 5;
---
- 11, 61, 111
- 11, 111, 111 *
- 111, 111, 111
---
With ORDER BY and no frame, the default is `RANGE UNBOUNDED PRECEDING`, which includes everything **equal** to the current row. Ties are added together. Write `ROWS UNBOUNDED PRECEDING` to go strictly one row at a time.
```

The same surprise makes `LAST_VALUE` seem broken: by default its frame ends at the current row, so it returns the current row. Give it the full frame, or use `FIRST_VALUE` with the order turned around.

```task
For player **10** (Manju), show **match_id**, **runs** and the running total as **total**, in match order.
--- starter
SELECT match_id, runs
FROM innings
WHERE player_id = 10
--- answer
SELECT match_id, runs, SUM(runs) OVER (ORDER BY match_id) AS total FROM innings WHERE player_id = 10 ORDER BY match_id;
--- hint
`SUM(runs) OVER (ORDER BY match_id)`.
--- must
over
```

```recall
What does ORDER BY inside OVER change for SUM?
---
The window becomes a frame from the start up to the current row (and its ties), so you get a running total instead of a full total.
```
```recall
ROWS or RANGE: what is the difference?
---
ROWS counts physical rows. RANGE treats rows with the same ORDER BY value as one step, so ties are included together. RANGE is the default.
```
