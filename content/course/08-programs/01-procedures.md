---
title: Stored procedures
world: bank
minutes: 9
blurb: Several statements with a name, kept in the server.
---
A **stored procedure** is a small program that lives in the database. You run it with `CALL`.

```sql run
DELIMITER //
CREATE PROCEDURE rich_list(IN least DECIMAL(10,2))
BEGIN
  SELECT holder, balance
  FROM accounts
  WHERE balance >= least
  ORDER BY balance DESC;
END //
DELIMITER ;

CALL rich_list(3000);
```

Why `DELIMITER`? The body contains semicolons, and the client would cut the statement at the first one. So you tell it to use `//` as the end mark for a while. It is a command for the client, not SQL. Drivers in Python or Node do not need it.

Parameters come in three kinds: `IN` (you give), `OUT` (you get back) and `INOUT` (both).

```sql run
DELIMITER //
CREATE PROCEDURE totals(OUT people INT, OUT money DECIMAL(12,2))
BEGIN
  SELECT COUNT(*), SUM(balance) INTO people, money FROM accounts;
END //
DELIMITER ;

CALL totals(@n, @m);
SELECT @n AS people, @m AS money;
```

`@n` is a **session variable**. It lives until you disconnect. `SELECT ... INTO` puts a one-row result into variables.

```quiz
What is a good reason to use a stored procedure?
- Every query is faster in one
- Several steps run on the server without a trip over the network for each *
- They are easier to test than code
---
Ten statements in one call save ten round trips, and people can be allowed to call it without touching the tables. The cost: logic hidden from your code, harder to test, version and debug. Many teams keep them to a minimum.
```

```task
Write a procedure **add_account** that takes a **new_id** (`INT`), a **new_holder** (`VARCHAR(30)`) and an **opening** balance (`DECIMAL(10,2)`), and inserts them into `accounts`. Then call it with 5, 'Esha', 900.
--- starter
DELIMITER //
CREATE PROCEDURE add_account(
BEGIN

END //
DELIMITER ;

CALL add_account(5, 'Esha', 900);
--- answer
DELIMITER //
CREATE PROCEDURE add_account(IN new_id INT, IN new_holder VARCHAR(30), IN opening DECIMAL(10,2))
BEGIN
  INSERT INTO accounts VALUES (new_id, new_holder, opening);
END //
DELIMITER ;
CALL add_account(5, 'Esha', 900);
--- hint
Parameters look like `IN new_id INT, IN new_holder VARCHAR(30), ...`.
```

```trap
Do not give a parameter the same name as a column. Inside the procedure, `WHERE id = id` compares the parameter with itself and matches every row.
```

```recall
What does DELIMITER do?
---
It changes the mark at which the client ends a statement, so that the semicolons inside a procedure body do not cut it short. It is a client command, not SQL.
```
```recall
What are IN, OUT and INOUT parameters?
---
IN passes a value in, OUT hands one back through a variable, INOUT does both.
```
