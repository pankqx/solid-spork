---
title: Copies: replication
db: none
minutes: 9
blurb: One machine will fail. The question is what happens in the next ten seconds.
---
**Replication** keeps the same data on several servers. One, the **primary** (or source), takes the writes. The others, **replicas**, copy its log and apply it.

You get:

- **Safety**: if one machine dies, another has the data.
- **More reads**: send reports to a replica.
- **Nearness**: a copy in Mumbai and one in Frankfurt.

You do **not** get more writes: every replica has to repeat every one of them. And it is **not a backup**. `DROP TABLE` is faithfully copied everywhere in milliseconds.

## How long to wait?

| | The primary says "done" when | If the primary dies |
|---|---|---|
| **Asynchronous** | it has written it itself | the last few writes can be lost |
| **Semi-synchronous** | at least one replica has received it | they survive |
| **Synchronous** | all have it | nothing lost, but one slow replica slows everyone |

MySQL is asynchronous by default.

## Replication lag

A replica may be a few milliseconds behind, or minutes when it is busy. A user changes their photo, the page reloads from a replica, and the old photo is there. "I just saved it!" Cures: read your own writes from the primary for a short while, or wait until the replica has caught up to the position of your write.

```quiz
Your shop is slow because of too many **writes**. Will five replicas help?
- Yes, the load is shared
- No, every replica repeats all the writes *
---
Replicas help reads. For writes you make them cheaper (fewer indexes, batching), buy a bigger machine, or shard.
```
```quiz
Someone runs `DELETE FROM users` by mistake on the primary. You have three replicas. What saves you?
- The replicas
- A backup, plus the binary log up to just before the mistake *
- Nothing
---
Restore last night's backup, then replay the binlog until the second before. That is **point-in-time recovery**.
```

```recall
What is the difference between asynchronous and semi-synchronous replication?
---
Asynchronous: the primary does not wait for replicas, so recent commits can be lost if it fails. Semi-synchronous: it waits until at least one replica has received the change.
```
```recall
Why is replication not a backup?
---
Mistakes are copied too. A deleted table is deleted on every replica within moments.
```
```recall
What is replication lag?
---
How far a replica is behind the primary. Reading from it can return old data.
```
