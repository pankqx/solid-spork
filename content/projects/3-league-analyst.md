---
title: Analyst for a cricket league
db: mysql
world: league
minutes: 60
blurb: Turn plain scores into the numbers a team would pay for. Uses levels 3 to 5.
---
You have `teams`, `players`, `matches` and `innings`. Every stage is one question from the coach. Keep each answer to a single query, and read the result as the coach would: does it make sense?

```task orange
**Most runs.** Show the player's **name**, the **team** name and total **runs**, top **5**. Break ties by name.
--- answer
SELECT p.name, t.name AS team, SUM(i.runs) AS runs FROM innings i JOIN players p ON p.id = i.player_id JOIN teams t ON t.id = p.team_id GROUP BY p.id ORDER BY runs DESC, p.name LIMIT 5;
--- hint
Two joins, group by the player's id.
```

```task average
**Batting average** is runs divided by the number of times **out** (not_out = 0). Show **name** and **average** rounded to 2 decimals, for players who were out **at least once** and have **at least 2 innings**. Highest first, then name.
--- answer
SELECT p.name, ROUND(SUM(i.runs) / SUM(i.not_out = 0), 2) AS average FROM innings i JOIN players p ON p.id = i.player_id GROUP BY p.id HAVING COUNT(*) >= 2 AND SUM(i.not_out = 0) >= 1 ORDER BY average DESC, p.name;
--- hint
`SUM(i.not_out = 0)` counts the times they were out.
```

```task share
**Who carries the team?** For each innings, find what percentage of their **team's runs in that match** the player made. Show **match_id**, **name** and **share** (rounded to a whole number) where the share is **over 60**. Order by share (largest first), match_id, name.
--- answer
WITH x AS (SELECT i.match_id, p.name, i.runs, SUM(i.runs) OVER (PARTITION BY i.match_id, p.team_id) AS team_runs FROM innings i JOIN players p ON p.id = i.player_id) SELECT match_id, name, ROUND(100 * runs / team_runs) AS share FROM x WHERE runs / team_runs > 0.6 ORDER BY share DESC, match_id, name;
--- hint
A window partitioned by match **and** team gives the team's runs on every row.
```

```task form
**Form.** For each player with at least 2 innings, compare their **last** innings with the one **before** it. Show **name**, **last_runs**, **before_runs** and **change_** (the difference). Order by change_ (largest first), then name.
--- answer
WITH x AS (SELECT player_id, runs, LAG(runs) OVER (PARTITION BY player_id ORDER BY match_id) AS b, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY match_id DESC) AS r FROM innings) SELECT p.name, x.runs AS last_runs, x.b AS before_runs, x.runs - x.b AS change_ FROM x JOIN players p ON p.id = x.player_id WHERE x.r = 1 AND x.b IS NOT NULL ORDER BY change_ DESC, p.name;
--- hint
`LAG` for the previous innings, and a `ROW_NUMBER` in reverse to keep only the last.
```

```task home
**Home advantage.** In one row, show how many matches had a winner (**decided**), how many the **home** side won (**home_wins**), and the percentage as **pct** rounded to 1 decimal.
--- answer
SELECT COUNT(winner_id) AS decided, SUM(winner_id = home_id) AS home_wins, ROUND(100 * AVG(winner_id = home_id), 1) AS pct FROM matches;
--- hint
A comparison with a NULL winner is NULL, and the aggregates skip it.
```

```task pairs
**Match-winning scores.** Show **name** and **n**: how many times the player was **top scorer of the match** (ties count for both) **and** their team won. Only those with n at least 1. Order by n (largest first), then name.
--- answer
WITH r AS (SELECT match_id, player_id, RANK() OVER (PARTITION BY match_id ORDER BY runs DESC) AS place FROM innings) SELECT p.name, COUNT(*) AS n FROM r JOIN players p ON p.id = r.player_id JOIN matches m ON m.id = r.match_id AND m.winner_id = p.team_id WHERE r.place = 1 GROUP BY p.id ORDER BY n DESC, p.name;
--- hint
Rank inside each match, then join to matches where the winner is the player's team.
```

If you enjoyed this, find a real open data set of ball-by-ball cricket scores, load it into MySQL on your computer, and ask it something nobody has asked.
