---
title: Cursors and error handlers
world: bank
minutes: 10
blurb: Walking row by row, and what to do when something fails.
---
A **cursor** goes through a result one row at a time. You need four things: declare it, open it, fetch in a loop, close it. And a **handler** to notice the end.

```sql run
DELIMITER //
CREATE PROCEDURE share_bonus(IN pot DECIMAL(10,2))
BEGIN
  DECLARE done INT DEFAULT 0;
  DECLARE acc INT;
  DECLARE part DECIMAL(10,2);
  DECLARE c CURSOR FOR SELECT id FROM accounts ORDER BY balance;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

  OPEN c;
  give: LOOP
    FETCH c INTO acc;
    IF done THEN LEAVE give; END IF;
    SET part = ROUND(pot / 2, 2);            -- half of what is left
    UPDATE accounts SET balance = balance + part WHERE id = acc;
    SET pot = pot - part;
  END LOOP;
  CLOSE c;
  SELECT * FROM accounts;
END //
DELIMITER ;

CALL share_bonus(800);
```

Each step depends on the one before, so this is one of the few honest uses of a cursor.

## All or nothing

An **exit handler** catches an error, cleans up and leaves the block. With a transaction, this is the standard shape of a safe money transfer:

```sql run
DELIMITER //
CREATE PROCEDURE pay(IN a INT, IN b INT, IN amount DECIMAL(10,2))
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SELECT 'Nothing was moved' AS result;
  END;

  START TRANSACTION;
  UPDATE accounts SET balance = balance - amount WHERE id = a;
  UPDATE accounts SET balance = balance + amount WHERE id = b;
  COMMIT;
  SELECT 'Paid' AS result;
END //
DELIMITER ;

CALL pay(1, 2, 500);
CALL pay(3, 2, 999999);
SELECT * FROM accounts;
```

The second call breaks the rule `balance >= 0`. The handler undoes it.

```quiz
In a handler, what is the difference between CONTINUE and EXIT?
- CONTINUE carries on after the failing statement, EXIT leaves the BEGIN block *
- EXIT stops the server
- CONTINUE tries the statement again
---
`NOT FOUND` with a cursor is usually CONTINUE, because reaching the end is normal. A real error is usually EXIT.
```

```task
Change `pay` so that it also refuses to move money when the **amount is zero or less**, by raising an error with `SIGNAL SQLSTATE '45000'`. The handler should then answer as before. Test it with `CALL pay(1, 2, -50)`.
--- starter
DELIMITER //
CREATE PROCEDURE pay(IN a INT, IN b INT, IN amount DECIMAL(10,2))
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SELECT 'Nothing was moved' AS result;
  END;
  START TRANSACTION;
  UPDATE accounts SET balance = balance - amount WHERE id = a;
  UPDATE accounts SET balance = balance + amount WHERE id = b;
  COMMIT;
  SELECT 'Paid' AS result;
END //
DELIMITER ;
CALL pay(1, 2, -50);
--- answer
DELIMITER //
CREATE PROCEDURE pay(IN a INT, IN b INT, IN amount DECIMAL(10,2))
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    SELECT 'Nothing was moved' AS result;
  END;
  START TRANSACTION;
  IF amount <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Amount must be positive'; END IF;
  UPDATE accounts SET balance = balance - amount WHERE id = a;
  UPDATE accounts SET balance = balance + amount WHERE id = b;
  COMMIT;
  SELECT 'Paid' AS result;
END //
DELIMITER ;
CALL pay(1, 2, -50);
--- hint
Before the first UPDATE: `IF amount <= 0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = '...'; END IF;`
```

```recall
What are the four steps of using a cursor?
---
DECLARE it for a query, OPEN it, FETCH rows into variables in a loop, CLOSE it. A NOT FOUND handler tells you when to stop.
```
```recall
How do you make a multi-statement procedure all-or-nothing?
---
Start a transaction, and declare an EXIT HANDLER FOR SQLEXCEPTION that does ROLLBACK. Commit at the end.
```
