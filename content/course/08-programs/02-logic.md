---
title: Variables, IF and loops
world: bank
minutes: 9
blurb: Enough of a programming language to make decisions.
---
Inside `BEGIN ... END`, `DECLARE` makes local variables. All the DECLAREs come first.

```sql run
DELIMITER //
CREATE PROCEDURE describe_account(IN which INT)
BEGIN
  DECLARE amount DECIMAL(10,2);
  DECLARE word VARCHAR(20) DEFAULT 'ordinary';

  SELECT balance INTO amount FROM accounts WHERE id = which;

  IF amount IS NULL THEN
    SET word = 'missing';
  ELSEIF amount >= 10000 THEN
    SET word = 'large';
  ELSEIF amount < 1000 THEN
    SET word = 'small';
  END IF;

  SELECT which AS id, amount, word;
END //
DELIMITER ;

CALL describe_account(4);
CALL describe_account(3);
CALL describe_account(77);
```

Loops come as `WHILE`, `REPEAT` and `LOOP`:

```sql run
DELIMITER //
CREATE PROCEDURE double_until(IN target INT)
BEGIN
  DECLARE x INT DEFAULT 1;
  DECLARE years INT DEFAULT 0;
  WHILE x < target DO
    SET x = x * 2;
    SET years = years + 1;
  END WHILE;
  SELECT years, x;
END //
DELIMITER ;

CALL double_until(1000);
```

```predict
What does it say?
---
DELIMITER //
CREATE PROCEDURE p()
BEGIN
  DECLARE i INT DEFAULT 5;
  REPEAT
    SET i = i + 1;
  UNTIL i > 3 END REPEAT;
  SELECT i;
END //
DELIMITER ;
CALL p();
---
- 5
- 6 *value
- 4
---
REPEAT checks at the **end**, so the body always runs at least once. WHILE checks at the start and would not have run at all.
```

```note
Think in sets first. A loop that updates accounts one at a time is slow, and one `UPDATE` with a good `WHERE` does the same in a single step. Loops are for work that truly must go step by step.
```

```task
Write a procedure **grade(m)** taking an `INT`, which shows one column **result**: `'A'` for 80 and above, `'B'` for 60 to 79, `'C'` for 40 to 59, and `'F'` below 40. Then call it with **67**.
--- starter
DELIMITER //
CREATE PROCEDURE grade(IN m INT)
BEGIN

END //
DELIMITER ;

CALL grade(67);
--- answer
DELIMITER //
CREATE PROCEDURE grade(IN m INT)
BEGIN
  DECLARE g CHAR(1);
  IF m >= 80 THEN SET g = 'A'; ELSEIF m >= 60 THEN SET g = 'B'; ELSEIF m >= 40 THEN SET g = 'C'; ELSE SET g = 'F'; END IF;
  SELECT g AS result;
END //
DELIMITER ;
CALL grade(67);
--- hint
Declare a variable, set it in the IF, and `SELECT` it at the end.
```

```recall
WHILE or REPEAT: what is the difference?
---
WHILE tests before the body and may not run at all. REPEAT tests after it and always runs at least once.
```
```recall
Where must DECLARE statements go?
---
At the top of a BEGIN ... END block, before other statements: variables first, then cursors, then handlers.
```
