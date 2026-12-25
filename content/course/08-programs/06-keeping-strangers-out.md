---
title: Keeping strangers out
minutes: 10
blurb: SQL injection is decades old and still works. Learn how, so that yours is not next.
---
Here is a login check in a web app, written the wrong way:

```js
const sql = "SELECT * FROM users WHERE name = '" + name + "' AND pass = '" + pass + "'"
```

A normal visitor types `asha`. A bad one types this as the name:

```text
' OR 1 = 1 --
```

The database cannot tell your text from theirs. It receives one string, and the string now says:

```sql run
CREATE TABLE users (id INT PRIMARY KEY, name VARCHAR(20), pass VARCHAR(20));
INSERT INTO users VALUES (1, 'asha', 'x7'), (2, 'admin', 'k9');
SELECT * FROM users WHERE name = '' OR 1 = 1 -- ' AND pass = ''
;
```

Every user comes back, and the app lets them in as the first one. This is **SQL injection**.

## The cure: never build SQL from input

Use a **prepared statement**. The query and the values travel separately, so a value can never become code.

```js
// Node, mysql2
await db.execute('SELECT id FROM users WHERE name = ?', [name])

// Python: cursor.execute("SELECT id FROM users WHERE name = %s", (name,))
```

MongoDB has its own version of the problem. If a login does `find({ name: req.body.name, pass: req.body.pass })` and the visitor sends JSON with `pass: { "$ne": null }`, the filter means "any password". Check that inputs are strings.

```quiz
Which of these stops SQL injection properly?
- Removing quotes from the input
- Placeholders with a prepared statement *
- Hiding error messages
- Checking the input in the browser
---
Filters always miss a case, and browser checks can be skipped. With placeholders the value is never read as SQL at all.
```

## Least privilege

Each program gets its own account, with only what it needs. A reporting tool has no business deleting.

```sql
CREATE USER 'report'@'10.0.0.%' IDENTIFIED BY 'a-long-random-password';
GRANT SELECT ON college.* TO 'report'@'10.0.0.%';

CREATE ROLE 'app_writer';
GRANT SELECT, INSERT, UPDATE ON shop.* TO 'app_writer';
GRANT 'app_writer' TO 'shop_api'@'%';

SHOW GRANTS FOR 'report'@'10.0.0.%';
REVOKE INSERT ON shop.* FROM 'app_writer';
```

If injection does happen, an account that can only `SELECT` limits the damage.

## The short list

- Placeholders everywhere, even for "internal" tools.
- Passwords stored with **bcrypt** or **Argon2**, never plain, never plain MD5.
- One account per program, no app logs in as `root`.
- The database port closed to the internet.
- Backups, and a restore you have actually tried.

```recall
What is SQL injection?
---
Input that the program glues into a query string, so that part of it runs as SQL. It can read, change or delete anything the account can.
```
```recall
Why do prepared statements stop injection?
---
The query is sent and parsed first; the values are sent separately and are only ever treated as data.
```
```recall
What is the principle of least privilege?
---
Give each user or program only the rights it needs, so that a mistake or break-in can do limited harm.
```
