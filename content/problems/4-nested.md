---
title: Subqueries and windows
db: mysql
---
## Dearer than average | easy | shop
```task
Show **name** and **price** of products that cost more than the **average of their own category**. Order by name.
--- answer
SELECT p.name, p.price FROM products p WHERE p.price > (SELECT AVG(q.price) FROM products q WHERE q.category = p.category) ORDER BY p.name;
--- hint
The inner query must look at the outer row's category.
--- also
INSERT INTO products (name, category, price, stock) VALUES ('Silver bowl', 'kitchen', 9000, 1);
```
## Second highest | medium | league
```task
Find the **second highest different** number of runs in any innings, as **runs**. If there is none, the answer must be one row with NULL.
--- answer
SELECT MAX(runs) AS runs FROM innings WHERE runs < (SELECT MAX(runs) FROM innings);
--- hint
The largest value below the largest value.
--- also
INSERT INTO innings VALUES (6, 1, 88, 30, 1);
```
## Best of each match | medium | league
```task
For each match show **match_id**, the player's **name** and **runs** of the top score. If two tie, show both. Order by match_id, then name.
--- answer
WITH r AS (SELECT match_id, player_id, runs, RANK() OVER (PARTITION BY match_id ORDER BY runs DESC) AS place FROM innings) SELECT r.match_id, p.name, r.runs FROM r JOIN players p ON p.id = r.player_id WHERE r.place = 1 ORDER BY r.match_id, p.name;
--- hint
RANK keeps ties, ROW_NUMBER does not.
```
## Running sales | medium | shop
```task
For each **ordered_on** date with orders that are **not cancelled**, show the date, the day's sales as **sales** (sum of `qty * price`) and the running total as **total**. Order by date.
--- answer
WITH d AS (SELECT o.ordered_on, SUM(i.qty * i.price) AS sales FROM orders o JOIN order_items i ON i.order_id = o.id WHERE o.status <> 'cancelled' GROUP BY o.ordered_on) SELECT ordered_on, sales, SUM(sales) OVER (ORDER BY ordered_on) AS total FROM d ORDER BY ordered_on;
--- hint
First the sum per day in a CTE, then a window over it.
--- also
INSERT INTO order_items VALUES (4, 1, 1, 320), (7, 1, 1, 320);
```
## Nobody home | medium | college
```task
Show the **name** of students who take **no course from their own department**. Leave out students without a department. Order by name.
--- answer
SELECT s.name FROM students s WHERE s.dept_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = s.id AND c.dept_id = s.dept_id) ORDER BY s.name;
--- hint
NOT EXISTS with a join inside.
--- also
INSERT INTO enrollments VALUES (8, 103, 50, '2025-08-10'), (6, 101, 60, '2025-08-10');
```
## The longest run | hard | league
```task
A player is in form when they score **30 or more**. Looking at each player's innings in order of `match_id`, find the **longest run of consecutive innings** in form. Show **player_id** and **streak** for players whose longest run is **2 or more**. Order by player_id.
--- answer
WITH n AS (SELECT player_id, match_id, runs, ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY match_id) AS i FROM innings), g AS (SELECT player_id, i - ROW_NUMBER() OVER (PARTITION BY player_id ORDER BY match_id) AS grp FROM n WHERE runs >= 30), s AS (SELECT player_id, grp, COUNT(*) AS len FROM g GROUP BY player_id, grp) SELECT player_id, MAX(len) AS streak FROM s GROUP BY player_id HAVING MAX(len) >= 2 ORDER BY player_id;
--- hint
Gaps and islands: number **all** innings of a player, then number only those in form. The difference stays the same inside a run.
--- hint
Group by player and that difference, count, and take the largest.
--- also
INSERT INTO innings VALUES (6, 1, 90, 30, 1), (6, 7, 44, 30, 0), (3, 1, 5, 9, 0);
```
## Under one mentor | hard | college
```task
For each professor, count **all** the people below them in the mentor tree, directly or further down, as **below**. Show **name** and **below** for those with at least one. Order by below (largest first), then name.
--- answer
WITH RECURSIVE t AS (SELECT mentor_id AS boss, id FROM professors WHERE mentor_id IS NOT NULL UNION ALL SELECT p.mentor_id, t.id FROM t JOIN professors p ON p.id = t.boss WHERE p.mentor_id IS NOT NULL) SELECT p.name, COUNT(*) AS below FROM t JOIN professors p ON p.id = t.boss GROUP BY p.id ORDER BY below DESC, p.name;
--- hint
Start with (mentor, person) pairs and climb: replace the mentor with the mentor's mentor.
--- also
INSERT INTO professors VALUES (7, 'Dr. New', 1, 50000, 6);
```
