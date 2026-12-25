---
title: Links that cannot break
world: empty
minutes: 9
blurb: What should happen to the children when a parent is deleted? You decide, in advance.
---
A **foreign key** promises that the row you point to exists. This is called **referential integrity**.

```sql run
CREATE TABLE authors (
  id INT PRIMARY KEY,
  name VARCHAR(40) NOT NULL
);
CREATE TABLE posts (
  id INT PRIMARY KEY,
  title VARCHAR(60) NOT NULL,
  author_id INT,
  FOREIGN KEY (author_id) REFERENCES authors(id) ON DELETE CASCADE
);
INSERT INTO authors VALUES (1, 'Asha'), (2, 'Joel');
INSERT INTO posts VALUES (10, 'On wells', 1), (11, 'On rain', 1), (12, 'On trains', 2);
```

A post by nobody is refused:

```sql run error
INSERT INTO posts VALUES (13, 'Ghost', 9);
```

Now delete Asha and watch the tables beside you.

```sql run
DELETE FROM authors WHERE id = 1;
SELECT * FROM posts;
```

Her posts went with her, because we asked for `ON DELETE CASCADE`. You have four choices:

| Choice | When the parent goes | Good for |
|---|---|---|
| `RESTRICT` or `NO ACTION` (the default) | refuse the delete | customers with orders |
| `CASCADE` | delete the children too | an order and its lines |
| `SET NULL` | keep the children, forget the parent | posts of a closed account |
| `ON UPDATE CASCADE` | follow a change of key | natural keys |

```quiz
A customer asks to be deleted, but the tax office needs your old invoices. Which action suits the link from invoices to customers?
- CASCADE
- SET NULL, or refuse and blank out the personal details *
- It does not matter
---
CASCADE would destroy the invoices. Think about what each delete will take with it before you write CASCADE.
```

```trap
CASCADE does not ask twice. One `DELETE FROM countries WHERE id = 91` with cascades below it can empty half a database.
```

```task
There are tables **authors** and **posts** (shown beside you when you run). Create **comments** with **id** whole number primary key, **post_id** whole number required, and **body** text up to 200 required. When a post is deleted, its comments must go too.
--- starter
CREATE TABLE authors (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL);
CREATE TABLE posts (id INT PRIMARY KEY, title VARCHAR(60) NOT NULL, author_id INT);
CREATE TABLE comments (

);
--- answer
CREATE TABLE authors (id INT PRIMARY KEY, name VARCHAR(40) NOT NULL); CREATE TABLE posts (id INT PRIMARY KEY, title VARCHAR(60) NOT NULL, author_id INT); CREATE TABLE comments (id INT PRIMARY KEY, post_id INT NOT NULL, body VARCHAR(200) NOT NULL, FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE);
--- hint
`FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE`.
```

```recall
What is referential integrity?
---
Every foreign key value either is NULL or matches an existing row in the parent table. The database refuses changes that would break this.
```
```recall
What do CASCADE, SET NULL and RESTRICT do when a parent row is deleted?
---
CASCADE deletes the child rows, SET NULL empties their foreign key, RESTRICT refuses the delete while children exist.
```
