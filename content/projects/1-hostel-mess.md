---
title: The hostel mess ledger
db: mysql
world: empty
minutes: 90
blurb: Design a small system from a conversation: members, meals, prices and monthly bills. Uses levels 3 to 7.
---
The mess manager says:

> *"Members come for breakfast, lunch or dinner. A meal's price depends on the type, and I change the prices now and then. At the end of the month I want a bill for each member. People also pay me in parts."*

Draw it on paper first. What are the things? Which prices must never change afterwards?

Each stage continues from the last one. If you get stuck, the answer to a stage becomes the starting point of the next, so you can always carry on.

```task schema
Create three tables.

- **members**: `id` INT primary key auto increment, `name` VARCHAR(40) required, `room` VARCHAR(10) required
- **meal_types**: `code` CHAR(1) primary key, `name` VARCHAR(20) required, `price` DECIMAL(6,2) required and above 0
- **meals**: `member_id` INT, `day` DATE, `code` CHAR(1), and `charged` DECIMAL(6,2) required. One member can eat each type only once a day. Link it to both other tables.
--- answer
CREATE TABLE members (id INT PRIMARY KEY AUTO_INCREMENT, name VARCHAR(40) NOT NULL, room VARCHAR(10) NOT NULL);
CREATE TABLE meal_types (code CHAR(1) PRIMARY KEY, name VARCHAR(20) NOT NULL, price DECIMAL(6,2) NOT NULL CHECK (price > 0));
CREATE TABLE meals (member_id INT, day DATE, code CHAR(1), charged DECIMAL(6,2) NOT NULL, PRIMARY KEY (member_id, day, code), FOREIGN KEY (member_id) REFERENCES members(id), FOREIGN KEY (code) REFERENCES meal_types(code));
--- hint
"Only once a day" makes the primary key (member_id, day, code).
--- why
`charged` copies the price on the day. When the price changes, old meals keep what they cost.
```

```task data
Add the meal types **B** Breakfast 40, **L** Lunch 70, **D** Dinner 65, in that order. Then add the members **Asha** (room A1), **Ravi** (A2) and **Meera** (B1).
--- answer
INSERT INTO meal_types VALUES ('B', 'Breakfast', 40), ('L', 'Lunch', 70), ('D', 'Dinner', 65);
INSERT INTO members (name, room) VALUES ('Asha', 'A1'), ('Ravi', 'A2'), ('Meera', 'B1');
--- hint
One INSERT for each table, several rows in each.
```

```task eat
Record that **every member** had **lunch** on **2025-08-01**, with **one** `INSERT ... SELECT` that takes the price from `meal_types`.
--- answer
INSERT INTO meals (member_id, day, code, charged) SELECT m.id, '2025-08-01', t.code, t.price FROM members m CROSS JOIN meal_types t WHERE t.code = 'L';
--- hint
Pair every member with the lunch row: `members CROSS JOIN meal_types ... WHERE code = 'L'`.
--- must
select
```

```task more
Add these meals, each charged at the current price: member 1 breakfast and dinner on 2025-08-01; member 2 dinner on 2025-08-02. **Then** raise the price of lunch to **75**, and record lunch for member 1 on 2025-08-02 at the new price.
--- answer
INSERT INTO meals VALUES (1, '2025-08-01', 'B', 40), (1, '2025-08-01', 'D', 65), (2, '2025-08-02', 'D', 65);
UPDATE meal_types SET price = 75 WHERE code = 'L';
INSERT INTO meals SELECT 1, '2025-08-02', code, price FROM meal_types WHERE code = 'L';
--- hint
The order matters: insert, update, insert.
```

```task bill
Create a view **bills** with **member_id**, **month** (as `'2025-08'`), **meals** (how many) and **total**. Then select everything from it, ordered by member_id.
--- answer
CREATE VIEW bills AS SELECT member_id, DATE_FORMAT(day, '%Y-%m') AS month, COUNT(*) AS meals, SUM(charged) AS total FROM meals GROUP BY member_id, DATE_FORMAT(day, '%Y-%m');
SELECT * FROM bills ORDER BY member_id;
--- hint
`DATE_FORMAT(day, '%Y-%m')` gives the month. Group by it too.
```

```task pay
Create **payments** (`id` INT primary key auto increment, `member_id` INT required and linked to members, `paid_on` DATE required, `amount` DECIMAL(8,2) required and above 0). Asha (1) pays 200 on 2025-08-20 and Ravi (2) pays 100 on 2025-08-21.
--- answer
CREATE TABLE payments (id INT PRIMARY KEY AUTO_INCREMENT, member_id INT NOT NULL, paid_on DATE NOT NULL, amount DECIMAL(8,2) NOT NULL CHECK (amount > 0), FOREIGN KEY (member_id) REFERENCES members(id));
INSERT INTO payments (member_id, paid_on, amount) VALUES (1, '2025-08-20', 200), (2, '2025-08-21', 100);
--- hint
Follow the rules from the first stage.
```

```task due
Show what every member still owes: **name**, **eaten** (total of their meals), **paid** and **due**, using 0 where there is nothing. Order by name. Beware of fan-out: a member has many meals **and** many payments.
--- answer
SELECT m.name, COALESCE(e.t, 0) AS eaten, COALESCE(p.t, 0) AS paid, COALESCE(e.t, 0) - COALESCE(p.t, 0) AS due FROM members m LEFT JOIN (SELECT member_id, SUM(charged) AS t FROM meals GROUP BY member_id) e ON e.member_id = m.id LEFT JOIN (SELECT member_id, SUM(amount) AS t FROM payments GROUP BY member_id) p ON p.member_id = m.id ORDER BY m.name;
--- hint
Add up meals and payments **separately**, each in its own subquery, and then join both to members.
```

You have built a system that can answer the manager's questions and cannot be talked into nonsense. To take it further on your own machine: add guests, holidays, and a small web page in front of it.
