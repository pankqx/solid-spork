---
title: Splitting the data: sharding
db: none
minutes: 10
blurb: When one machine cannot hold it, or cannot write fast enough.
---
**Sharding** (horizontal partitioning) puts different rows on different servers. Each **shard** holds a part, and is usually a replica set itself. The **shard key** decides where a document goes.

The whole art is choosing that key. Pour documents in and compare:

```sim shard
```

A good shard key:

1. has **many different values**, so the data can be split finely
2. **spreads** writes evenly, with no single value everyone uses
3. does **not only grow**: time stamps and ObjectIds send every new write to the last shard
4. appears in **most queries**, so they go to one shard (**targeted**) and not to all (**scatter-gather**)

You rarely get all four. `{ customer_id: 1, created_at: 1 }` is a common compromise.

| | Range | Hash |
|---|---|---|
| Neighbours stay together | yes | no |
| Range queries | few shards | every shard |
| Growing keys | one hot shard | spread evenly |

## What you lose

- Joins and transactions across shards are slow or impossible.
- `UNIQUE` works only if it includes the shard key.
- Backups, upgrades and schema changes are all harder.

MongoDB has sharding built in: `mongos` routes the queries and config servers remember who has what. Ordinary MySQL does not. People use **Vitess**, or shard in the app. (NDB Cluster is a separate engine that shards by itself.)

```note
**Partitioning** in MySQL is different: one server, one table, several files, for example one for each month. Old months can be dropped in an instant. It does not spread the load over machines.
```

```quiz
A chat app shards messages by `country`. 80% of users are in India. What is wrong?
- Nothing
- One shard gets 80% of the work, and it cannot be split *
- Countries can change
---
Too few values, and one of them enormous. Use the conversation id: many values, and one conversation stays together.
```
```quiz
When should you shard?
- From the first day, to be ready
- When a bigger machine, better indexes, caching and replicas are no longer enough *
---
A single good server handles far more than most products will ever need. Sharding early buys all of the pain and none of the gain.
```

```recall
What makes a good shard key?
---
Many different values, even spread, not steadily increasing, and present in most queries.
```
```recall
What is a scatter-gather query?
---
One that does not include the shard key, so the router must ask every shard and combine the answers.
```
```recall
How does sharding differ from replication?
---
Replication copies the same data to several servers, for safety and reads. Sharding puts different data on each, for size and writes.
```
