---
title: Changing a table that is in use
world: shop
minutes: 8
blurb: Needs change. ALTER TABLE changes the shape without losing the rows.
---
```sql run
ALTER TABLE customers ADD COLUMN phone VARCHAR(15) AFTER email;
ALTER TABLE customers RENAME COLUMN signed_up TO joined_on;
ALTER TABLE customers MODIFY name VARCHAR(80) NOT NULL;
DESCRIBE customers;
```

`MODIFY` needs the **whole** definition again. Leave out `NOT NULL`, and it is gone.

```sql run
ALTER TABLE products ADD CONSTRAINT stock_ok CHECK (stock >= 0);
ALTER TABLE products ADD INDEX by_category (category);
SHOW CREATE TABLE products;
```

`SHOW CREATE TABLE` prints the exact statement that would build the table. It is the best documentation you have.

```predict
You add a required column with no default to a table that has rows. What do the old rows get?
---
ALTER TABLE orders ADD COLUMN gift INT NOT NULL;
SELECT DISTINCT gift FROM orders;
---
- NULL
- 0 *value
- The change is refused
---
MySQL quietly fills in the type's zero value: 0 for numbers, an empty string for text. That may be a lie about your data. Add the column as nullable, fill it properly, and then make it NOT NULL.
```

## On a live system

Changing a table with a hundred million rows can take hours or lock out writers. A safe way to rename or replace a column without stopping the app is **expand, migrate, contract**:

1. Add the new column. The app writes to both.
2. Copy the old values across, in small batches.
3. Switch reads to the new column.
4. Drop the old one, days later.

Keep every change as a numbered file in Git, called a **migration**, so that every copy of the database can be brought to the same shape. Tools such as Flyway, Prisma and Django do this.

```task
Change **products** so that: there is a new column **sku**, text up to 20, optional, and no two products may have the same **sku**; and **stock** is renamed to **in_stock**.
--- starter
ALTER TABLE products
--- answer
ALTER TABLE products ADD COLUMN sku VARCHAR(20) UNIQUE; ALTER TABLE products RENAME COLUMN stock TO in_stock;
--- hint
`ADD COLUMN sku VARCHAR(20) UNIQUE`.
--- hint
`RENAME COLUMN stock TO in_stock`. You can use two ALTER statements.
```

```recall
What is easy to lose when you use MODIFY?
---
Anything you do not repeat: NOT NULL, DEFAULT, AUTO_INCREMENT, comments. MODIFY replaces the whole column definition.
```
```recall
What is the expand, migrate, contract pattern?
---
Add the new structure beside the old, copy data and switch the app over step by step, then remove the old. Each step works with the running app.
```
