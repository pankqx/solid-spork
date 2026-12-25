---
title: Ranking and the top of each group
world: league
minutes: 10
blurb: The top three per team, the latest order per customer: one pattern solves them all.
---
Welcome to the cricket league. `ROW_NUMBER`, `RANK` and `DENSE_RANK` number the rows of a window in the order you give.

```sql run
SELECT match_id, player_id, runs,
  ROW_NUMBER() OVER (ORDER BY runs DESC) AS row_no,
  RANK()       OVER (ORDER BY runs DESC) AS rnk,
  DENSE_RANK() OVER (ORDER BY runs DESC) AS dense
FROM innings
WHERE match_id IN (5, 6);
```

Look at the two scores of 50.

- `ROW_NUMBER` never repeats. Between equals it picks an order you cannot rely on.
- `RANK` gives both the same place, then **skips**: 2, 2, 4.
- `DENSE_RANK` gives both the same place and does **not** skip: 2, 2, 3.

## Top N per group

Number the rows inside each group, wrap it, keep the first few.

```sql run
WITH ranked AS (
  SELECT match_id, player_id, runs,
    RANK() OVER (PARTITION BY match_id ORDER BY runs DESC) AS place
  FROM innings
)
SELECT r.match_id, p.name, r.runs
FROM ranked r
JOIN players p ON p.id = r.player_id
WHERE r.place = 1
ORDER BY r.match_id;
```

Learn this shape by heart. Interviewers love it, and so do real reports.

```predict
Match 6 has two scores of 45. Rohan's team wants "the third best score". Which function finds the third **distinct** score?
---
SELECT runs, DENSE_RANK() OVER (ORDER BY runs DESC) AS d
FROM innings WHERE match_id = 6;
---
- ROW_NUMBER
- RANK
- DENSE_RANK *
---
88, 45, 45, 19. With DENSE_RANK, 19 is third. With RANK it is fourth and nobody is third. "The nth highest salary" in interviews means DENSE_RANK too.
```

```task
Show the **two highest** scores of **each player**: **player_id**, **runs** and **place** (1 or 2). Break ties by the smaller `match_id`. Order by player_id, then place.
--- starter
WITH ranked AS (

)
SELECT player_id, runs, place
FROM ranked
--- answer
WITH ranked AS (SELECT player_id, runs, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY runs DESC, match_id) AS place FROM innings) SELECT player_id, runs, place FROM ranked WHERE place <= 2 ORDER BY player_id, place;
--- hint
Partition by `player_id`, order by `runs DESC, match_id`.
--- hint
Because ties are broken, use `ROW_NUMBER`.
```

```recall
ROW_NUMBER, RANK, DENSE_RANK for scores 90, 80, 80, 70?
---
ROW_NUMBER 1 2 3 4. RANK 1 2 2 4. DENSE_RANK 1 2 2 3.
```
```recall
How do you get the top N rows of each group?
---
Number them with ROW_NUMBER() OVER (PARTITION BY group ORDER BY value DESC) in a CTE, then keep numbers up to N outside.
```
