---
title: Design
---
```recall
Explain normalisation in one minute.
---
Arrange tables so that each fact is stored once. 1NF: single values. 2NF: nothing depends on part of a key. 3NF: nothing depends on a non-key column. BCNF: every determinant is a key. It prevents update, insert and delete anomalies.
```
```recall
When would you denormalise?
---
When reads are far more frequent than writes and the joins are measured to be too slow. Decide who keeps the copy correct.
```
```recall
Primary key or unique key: what is the difference?
---
One primary key per table, never NULL, and it clusters the table in InnoDB. There can be many unique keys, and in MySQL they may hold several NULLs.
```
```recall
AUTO_INCREMENT or UUID for a primary key?
---
AUTO_INCREMENT is small and always inserts at the end. A UUID can be made anywhere without asking the server and does not reveal counts, but random ones are large and scatter inserts. Time-ordered ones (UUIDv7) are a good middle way.
```
```recall
How would you store tags on posts?
---
Many to many: tags(id, name) and post_tags(post_id, tag_id) with a composite primary key and an index the other way round. In MongoDB, an array on the post with a multikey index.
```
```recall
What is a foreign key for, and what does it cost?
---
It guarantees that the parent exists. Each insert or update of the child must check the parent, and deletes of the parent must check the children.
```
```recall
Star schema: what is it?
---
A design for analytics: one large fact table (sales) surrounded by dimension tables (date, product, shop). Few joins, easy to group.
```
