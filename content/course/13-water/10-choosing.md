---
title: Choosing a database
db: none
minutes: 9
blurb: The honest answer to MySQL or MongoDB, and to all the others.
---
Start from four questions, not from fashion.

1. **What shape is the data?** Many things linked to each other, or self-contained bundles?
2. **What must never be wrong?** Money, stock and bookings want constraints and transactions.
3. **How will it be read?** By many different questions, or always in the same two ways?
4. **What does the team know?** A database your team understands beats a better one it does not.

| Kind | Example | At its best |
|---|---|---|
| Relational | MySQL, PostgreSQL | linked data, strict rules, questions you have not thought of yet |
| Document | MongoDB | bundles read together, changing shapes |
| Key-value | Redis, DynamoDB | one key in, one value out, very fast: sessions, caches |
| Wide column | Cassandra | huge write volume, known queries |
| Graph | Neo4j | friends of friends, routes, fraud rings |
| Search | Elasticsearch | full text, spelling mistakes, relevance |
| Column store | ClickHouse, BigQuery, DuckDB | analytics |
| Vector | pgvector, and most of the above by now | similar meaning, for AI apps |
| Time series | InfluxDB, TimescaleDB | measurements over time |

**If you are not sure, take a relational database.** It keeps the most doors open. MySQL and PostgreSQL store JSON too, and they will carry a product a very long way.

Big systems use several: MySQL for orders, Redis for sessions, a search engine for the search box. That is **polyglot persistence**. Each one more is another thing to back up, watch and keep in step, so add them one at a time, when it hurts.

```quiz
An online exam: questions, students, attempts, marks, and results that must be exactly right. What do you start with?
- A relational database *
- A graph database
- A key-value store
---
Linked data, strict rules, and many kinds of report.
```
```quiz
A content site: articles with blocks of text, images, quizzes, polls, all different, always loaded whole. What fits naturally?
- A document database *
- A wide-column store
---
A bundle of varied parts, read together. A relational database with a JSON column would be a fine answer too.
```

```recall
Name four questions to ask before choosing a database.
---
What shape is the data? What must never be wrong? How will it be read? What does the team know?
```
```recall
What is polyglot persistence?
---
Using different kinds of database for different parts of one system. More fit, more to operate.
```
