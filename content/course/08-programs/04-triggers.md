---
title: Triggers
world: bank
minutes: 10
blurb: Code that runs by itself whenever rows change.
---
A **trigger** is attached to a table and fires on `INSERT`, `UPDATE` or `DELETE`, either `BEFORE` or `AFTER`, once for each row. Inside it, `NEW` is the row as it will be and `OLD` is the row as it was.

The classic use is an **audit log**: who changed what, and from what.

```sql run
CREATE TABLE audit (
  id INT PRIMARY KEY AUTO_INCREMENT,
  account_id INT,
  old_balance DECIMAL(10,2),
  new_balance DECIMAL(10,2)
);
DELIMITER //
CREATE TRIGGER log_balance AFTER UPDATE ON accounts
FOR EACH ROW
BEGIN
  IF NEW.balance <> OLD.balance THEN
    INSERT INTO audit (account_id, old_balance, new_balance)
    VALUES (NEW.id, OLD.balance, NEW.balance);
  END IF;
END //
DELIMITER ;

UPDATE accounts SET balance = balance + 100 WHERE balance > 4000;
SELECT * FROM audit;
```

Nobody has to remember to write the log. Even a change made by hand is recorded.

A `BEFORE` trigger can fix or refuse the row. `SIGNAL` raises an error of your own:

```sql run
DELIMITER //
CREATE TRIGGER check_open BEFORE INSERT ON accounts
FOR EACH ROW
BEGIN
  SET NEW.holder = TRIM(NEW.holder);
  IF NEW.balance < 500 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Open an account with at least 500';
  END IF;
END //
DELIMITER ;
```
```sql run error
INSERT INTO accounts VALUES (8, '  Hari  ', 200);
```

| | NEW | OLD |
|---|---|---|
| INSERT | yes | no |
| UPDATE | yes | yes |
| DELETE | no | yes |

```predict
The audit trigger is in place. The UPDATE is rolled back. What is in the audit table?
---
CREATE TABLE audit (account_id INT);
CREATE TRIGGER t AFTER UPDATE ON accounts FOR EACH ROW INSERT INTO audit VALUES (NEW.id);
START TRANSACTION;
UPDATE accounts SET balance = 0;
ROLLBACK;
SELECT COUNT(*) FROM audit;
---
- 4
- 0 *value
- 1
---
A trigger is part of the statement that fired it, so its work is undone too. That is usually what you want, but it also means you cannot use a trigger to log **failed** attempts.
```

```trap
Triggers are invisible. Six months later someone wonders why inserts are slow, or why a value changes "by itself". Keep them short, document them, and prefer constraints when a constraint can do the job.
```

```task
Create a table **closed** (**id** `INT`, **holder** `VARCHAR(30)`) and a trigger **keep_closed** that copies the id and holder of every **deleted** account into it. Then delete account **2**. (Its transfers do not block it: account 2 has none.)
--- starter
CREATE TABLE closed (id INT, holder VARCHAR(30));
DELIMITER //

DELIMITER ;
DELETE FROM accounts WHERE id = 2;
SELECT * FROM closed;
--- answer
CREATE TABLE closed (id INT, holder VARCHAR(30));
DELIMITER //
CREATE TRIGGER keep_closed AFTER DELETE ON accounts FOR EACH ROW
BEGIN
  INSERT INTO closed VALUES (OLD.id, OLD.holder);
END //
DELIMITER ;
DELETE FROM accounts WHERE id = 2;
SELECT * FROM closed;
--- hint
`CREATE TRIGGER keep_closed AFTER DELETE ON accounts FOR EACH ROW`.
--- hint
In a delete trigger the row is called `OLD`.
```

```recall
What are NEW and OLD, and which exist for each event?
---
The row after and before the change. INSERT has NEW, DELETE has OLD, UPDATE has both.
```
```recall
Give one good and one bad use of triggers.
---
Good: an audit log or keeping a copied total in step. Bad: hiding important business logic where nobody looks, or doing what a constraint could do.
```
