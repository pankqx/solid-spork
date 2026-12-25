---
title: Good splits, and when to break the rules
world: empty
minutes: 10
blurb: A split is only good if you can put the pieces back together.
---
## Lossless join

Cut a table in two carelessly and joining it again gives rows that were never there.

```predict
Split (student, course, tutor) by course. Then join the pieces. The original has 3 rows. How many come back?
---
CREATE TABLE a (student VARCHAR(10), course VARCHAR(10));
CREATE TABLE b (course VARCHAR(10), tutor VARCHAR(10));
INSERT INTO a VALUES ('Asha','DB'), ('Ravi','DB'), ('Asha','OS');
INSERT INTO b VALUES ('DB','Rao'), ('DB','Iyer'), ('OS','Rao');
SELECT * FROM a JOIN b ON a.course = b.course;
---
- 3
- 5 *rows
- 6
---
DB has two tutors, so both DB students now appear with both. The extra rows are called **spurious tuples**. You did not lose rows. You lost the truth about which ones were real, and that is what "lossy" means.
```

A split of R into R1 and R2 is **lossless** when the shared columns are a key of at least one side: (R1 ∩ R2) → R1 or (R1 ∩ R2) → R2.

A good split is **lossless** (always required) and **dependency preserving** (nice to have). 3NF can always give you both. BCNF always gives the first.

## 4NF, briefly

An employee has skills and languages, and the two have nothing to do with each other. Storing them in one table forces every combination: 3 skills × 2 languages = 6 rows. This is a **multivalued dependency**, written emp ↠ skill. **4NF** says: keep independent lists in separate tables.

## Breaking the rules on purpose

Normal forms protect **writes**. Sometimes **reads** hurt: a home page that needs eight joins. **Denormalising** means storing a fact twice, knowingly:

- a `comment_count` on each post
- the customer's name copied onto an invoice, which should not change anyway
- a nightly table of sales totals

The rule of thumb is: **normalise until it hurts, denormalise until it works**. For every copy, write down who keeps it up to date (a trigger, the app, a nightly job), because now it can be wrong.

```task
Posts and their comments are in the starter. Set **comment_count** in `posts` to the true number of comments, with **one** UPDATE. Posts without comments must show 0.
--- starter
CREATE TABLE posts (id INT PRIMARY KEY, title VARCHAR(20), comment_count INT);
CREATE TABLE comments (id INT PRIMARY KEY, post_id INT);
INSERT INTO posts VALUES (1, 'Wells', 9), (2, 'Rain', NULL), (3, 'Trains', 1);
INSERT INTO comments VALUES (1, 1), (2, 1), (3, 3);
--- answer
CREATE TABLE posts (id INT PRIMARY KEY, title VARCHAR(20), comment_count INT); CREATE TABLE comments (id INT PRIMARY KEY, post_id INT); INSERT INTO posts VALUES (1, 'Wells', 9), (2, 'Rain', NULL), (3, 'Trains', 1); INSERT INTO comments VALUES (1, 1), (2, 1), (3, 3); UPDATE posts p SET comment_count = (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id);
--- hint
`SET comment_count = (SELECT COUNT(*) ... WHERE c.post_id = p.id)`.
```

```recall
When is a decomposition lossless?
---
When the columns shared by the two parts are a key of at least one of them. Then the join gives back exactly the original rows.
```
```recall
What is denormalisation, and what does it cost?
---
Storing a fact more than once to make reads faster. The cost is that writes must keep every copy in step, or the data contradicts itself.
```
```recall
What does 4NF deal with?
---
Independent multivalued facts in one table, such as skills and languages of an employee. Each list goes in its own table.
```
