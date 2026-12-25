---
title: Seat booking that never sells twice
db: mysql
world: empty
minutes: 90
blurb: Two people press Book at the same instant. Make the database decide, fairly and correctly. Uses levels 6, 8, 9 and 10.
---
This is the classic interview system: shows, seats and bookings. The hard part is not storing it. It is that two buyers must never get the same seat, and nobody may hold a seat for ever without paying.

```task tables
Create:

- **shows**: `id` INT primary key, `film` VARCHAR(40) required, `starts` DATETIME required
- **seats**: `show_id` INT and `seat_no` INT together the primary key; `state` ENUM('free','held','sold') required, default 'free'; `holder` VARCHAR(30) optional; `held_until` DATETIME optional; linked to shows, and deleted together with the show
--- answer
CREATE TABLE shows (id INT PRIMARY KEY, film VARCHAR(40) NOT NULL, starts DATETIME NOT NULL);
CREATE TABLE seats (show_id INT, seat_no INT, state ENUM('free', 'held', 'sold') NOT NULL DEFAULT 'free', holder VARCHAR(30), held_until DATETIME, PRIMARY KEY (show_id, seat_no), FOREIGN KEY (show_id) REFERENCES shows(id) ON DELETE CASCADE);
--- hint
`ON DELETE CASCADE` on the foreign key.
```

```task fill
Add show **1**, *Coconut Republic*, starting **2025-09-05 18:30:00**. Then create its seats **1 to 20**, all free, with **one** INSERT and a recursive CTE.
--- answer
INSERT INTO shows VALUES (1, 'Coconut Republic', '2025-09-05 18:30:00');
INSERT INTO seats (show_id, seat_no) WITH RECURSIVE n AS (SELECT 1 AS i UNION ALL SELECT i + 1 FROM n WHERE i < 20) SELECT 1, i FROM n;
--- hint
`INSERT INTO seats (show_id, seat_no) WITH RECURSIVE n AS (...) SELECT 1, i FROM n;`
--- must
recursive
```

```task hold
Asha wants seat **7** at **2025-09-05 12:00:00**. With **one UPDATE**, hold it for her until **12:10:00**, but only if it is **free**, or if someone's hold has **run out** (`held_until` before 12:00:00).
--- answer
UPDATE seats SET state = 'held', holder = 'Asha', held_until = '2025-09-05 12:10:00' WHERE show_id = 1 AND seat_no = 7 AND (state = 'free' OR (state = 'held' AND held_until < '2025-09-05 12:00:00'));
--- hint
All the checks go into the WHERE. If it changes 0 rows, somebody else was first.
--- must
state\s*=\s*'free'
held_until\s*<
--- why
There is no moment between checking and taking. That is why this is safe without any extra lock.
```

```task sell
Write a procedure **buy(s INT, n INT, who VARCHAR(30), at_time DATETIME)** that turns a hold into a sale: set the seat to `'sold'` only if it is **held by that person** and the hold has **not run out** at `at_time`. If no row changes, raise an error with SQLSTATE `'45000'` and the message `'Seat is not yours to buy'`. Then call `buy(1, 7, 'Asha', '2025-09-05 12:05:00')`.
--- answer
DELIMITER //
CREATE PROCEDURE buy(IN s INT, IN n INT, IN who VARCHAR(30), IN at_time DATETIME)
BEGIN
  UPDATE seats SET state = 'sold', held_until = NULL WHERE show_id = s AND seat_no = n AND state = 'held' AND holder = who AND held_until >= at_time;
  IF ROW_COUNT() = 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Seat is not yours to buy'; END IF;
END //
DELIMITER ;
CALL buy(1, 7, 'Asha', '2025-09-05 12:05:00');
--- starter
DELIMITER //
CREATE PROCEDURE buy(IN s INT, IN n INT, IN who VARCHAR(30), IN at_time DATETIME)
BEGIN

END //
DELIMITER ;
CALL buy(1, 7, 'Asha', '2025-09-05 12:05:00');
--- hint
`ROW_COUNT()` tells you how many rows the last statement changed.
--- hint
Set `held_until = NULL` when it is sold.
```

```task log
Money needs a trail. Create **sales** (`id` INT primary key auto increment, `show_id` INT required, `seat_no` INT required, `holder` VARCHAR(30)) and a trigger **on_sold** that adds a row whenever a seat **becomes** `'sold'`. Then hold and buy seat **8** for Ravi: set it to held until `2025-09-05 12:20:00` with an UPDATE, and call `buy(1, 8, 'Ravi', '2025-09-05 12:15:00')`.
--- answer
CREATE TABLE sales (id INT PRIMARY KEY AUTO_INCREMENT, show_id INT NOT NULL, seat_no INT NOT NULL, holder VARCHAR(30));
DELIMITER //
CREATE TRIGGER on_sold AFTER UPDATE ON seats FOR EACH ROW
BEGIN
  IF NEW.state = 'sold' AND OLD.state <> 'sold' THEN INSERT INTO sales (show_id, seat_no, holder) VALUES (NEW.show_id, NEW.seat_no, NEW.holder); END IF;
END //
DELIMITER ;
UPDATE seats SET state = 'held', holder = 'Ravi', held_until = '2025-09-05 12:20:00' WHERE show_id = 1 AND seat_no = 8 AND state = 'free';
CALL buy(1, 8, 'Ravi', '2025-09-05 12:15:00');
--- hint
"Becomes sold" means `NEW.state = 'sold' AND OLD.state <> 'sold'`.
```

```task free
A job runs each minute and frees the holds that have run out. Add an index named **by_hold** on `(state, held_until)`, so that it does not lock the whole table, and write the UPDATE for the moment **2025-09-05 13:00:00**: state back to `'free'`, holder and held_until empty.
--- answer
CREATE INDEX by_hold ON seats (state, held_until);
UPDATE seats SET state = 'free', holder = NULL, held_until = NULL WHERE state = 'held' AND held_until < '2025-09-05 13:00:00';
--- hint
Equality first (`state`), then the range (`held_until`).
```

Now try to break it. Here are two buyers after the same seat:

```sessions
A: CREATE TABLE seat (no INT PRIMARY KEY, who VARCHAR(10));
A: INSERT INTO seat VALUES (7, NULL);
A: START TRANSACTION;
B: START TRANSACTION;
A: UPDATE seat SET who = 'Asha' WHERE no = 7 AND who IS NULL;
B: UPDATE seat SET who = 'Ravi' WHERE no = 7 AND who IS NULL;
A: COMMIT;
B: SELECT * FROM seat;
B: COMMIT;
```

Ravi's UPDATE waited, looked again at the newest version, and changed 0 rows. Exactly one winner, every time.
