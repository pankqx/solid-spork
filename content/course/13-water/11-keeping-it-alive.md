---
title: Keeping it alive
db: none
minutes: 9
blurb: The unglamorous work that decides whether you sleep at night.
---
## Backups

| | Logical | Physical |
|---|---|---|
| What | SQL or JSON text | copies of the files |
| Tool | `mysqldump`, `mongodump` | Percona XtraBackup, disk snapshots |
| Good | portable, readable | fast for large data |
| Bad | slow to restore | same version, whole server |

```bash
mysqldump --single-transaction --routines --triggers shop > shop.sql
mysql shop < shop.sql

mongodump --db shop --out backup/
mongorestore backup/
```

`--single-transaction` takes the whole dump from one snapshot. You know why that works: REPEATABLE READ and MVCC.

- **3-2-1**: three copies, on two kinds of storage, one somewhere else.
- **RPO**: how much data may you lose? **RTO**: how long may you be down?
- **A backup you have never restored is a hope, not a backup.** Practise.

## What to watch

| Number | Worry when |
|---|---|
| Slow queries per minute | it climbs |
| Connections in use | near the limit |
| Buffer pool hit rate | falls below 99% |
| Replication lag | more than a few seconds |
| Longest open transaction | minutes |
| Free disk space | under 20% |

## Connection pools

Opening a connection takes several trips over the network. Apps keep a **pool** of open ones and lend them out. A pool of 10 to 20 per app server is usually plenty. Hundreds of connections make a database **slower**, because they fight over the same few processor cores.

```quiz
The app is slow, so someone raises the pool from 20 to 500. What often happens?
- It gets faster
- It gets slower *
---
The database was already busy. Now 500 queries compete at once instead of waiting politely outside.
```
```quiz
Your RPO is 5 minutes. Is a nightly backup enough?
- Yes
- No, you also need the binary log, copied away every few minutes *
---
Nightly alone could lose almost a whole day.
```

```recall
What does mysqldump --single-transaction do?
---
It dumps from one consistent snapshot without locking InnoDB tables, so the site keeps working.
```
```recall
What are RPO and RTO?
---
Recovery point objective: how much recent data you can afford to lose. Recovery time objective: how long you can afford to be down.
```
```recall
Why can a larger connection pool make things slower?
---
More queries run at the same time than the server has cores and disks for, so they contend with each other.
```
