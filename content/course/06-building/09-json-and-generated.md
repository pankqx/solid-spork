---
title: JSON columns and generated columns
world: empty
minutes: 9
blurb: A little freedom inside a strict table, and values that work themselves out.
---
Sometimes a few properties differ from row to row. MySQL has a `JSON` type for that.

```sql run
CREATE TABLE gadgets (
  id INT PRIMARY KEY,
  name VARCHAR(40) NOT NULL,
  specs JSON
);
INSERT INTO gadgets VALUES
 (1, 'Phone', '{"ram": 8, "colours": ["black", "teal"], "camera": {"mp": 50}}'),
 (2, 'Kettle', '{"litres": 1.5, "colours": ["steel"]}');
SELECT name, specs->>'$.camera.mp' AS camera, specs->>'$.colours[0]' AS first_colour
FROM gadgets;
```

`->` takes a piece out as JSON. `->>` takes it out as plain text, without the quotes. A path that is not there gives NULL.

```sql run
UPDATE gadgets SET specs = JSON_SET(specs, '$.ram', 12, '$.sale', true) WHERE id = 1;
SELECT name FROM gadgets WHERE JSON_CONTAINS(specs->'$.colours', '"teal"');
```

## Generated columns

A **generated column** is worked out from the others. Nobody can set it, so it can never be wrong.

```sql run
CREATE TABLE lines_ (
  id INT PRIMARY KEY,
  qty INT NOT NULL,
  price DECIMAL(8,2) NOT NULL,
  total DECIMAL(10,2) GENERATED ALWAYS AS (qty * price) STORED
);
INSERT INTO lines_ (id, qty, price) VALUES (1, 3, 99.50);
UPDATE lines_ SET qty = 4;
SELECT * FROM lines_;
```

The two ideas meet: you cannot index a JSON column directly, but you can index a column generated from it.

```sql run
ALTER TABLE gadgets
  ADD COLUMN ram INT GENERATED ALWAYS AS (specs->>'$.ram') STORED,
  ADD INDEX by_ram (ram);
SELECT name, ram FROM gadgets WHERE ram >= 8;
```

```quiz
Which of these should be a proper column and not a key inside JSON?
- The customer an order belongs to *
- Optional gift-wrap wishes
- Settings of a third-party widget
---
You will join on it, filter by it, and need a foreign key. JSON has no types, no foreign keys and no NOT NULL. If you use it in WHERE every day, it deserves a column.
```

```task
From **gadgets** (built for you in the starter), show **name** and the number of colours as **colours**, ordered by name. Keep the first two statements as they are.
--- starter
CREATE TABLE gadgets (id INT PRIMARY KEY, name VARCHAR(40), specs JSON);
INSERT INTO gadgets VALUES (1, 'Phone', '{"colours": ["black", "teal"]}'), (2, 'Kettle', '{"colours": ["steel"]}');
SELECT name
FROM gadgets;
--- answer
CREATE TABLE gadgets (id INT PRIMARY KEY, name VARCHAR(40), specs JSON); INSERT INTO gadgets VALUES (1, 'Phone', '{"colours": ["black", "teal"]}'), (2, 'Kettle', '{"colours": ["steel"]}'); SELECT name, JSON_LENGTH(specs->'$.colours') AS colours FROM gadgets ORDER BY name;
--- hint
`JSON_LENGTH(specs->'$.colours')` counts the elements.
```

```recall
What is the difference between -> and ->> ?
---
-> returns JSON, with quotes around text. ->> returns the value as plain text.
```
```recall
How do you make searches inside a JSON column fast in MySQL?
---
Create a generated column from the path and put an index on that column.
```
