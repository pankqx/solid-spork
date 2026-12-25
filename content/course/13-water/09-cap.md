---
title: CAP, and what it really says
db: none
minutes: 9
blurb: The most quoted and least understood three letters in databases.
---
Picture two servers in two cities, and the cable between them is cut. A client writes to one. Another reads from the other. You have two choices:

- Refuse to answer until the cable is back: **consistent**, but not **available**.
- Answer with what you have, perhaps old: **available**, but not **consistent**.

That is the **CAP theorem**: when the network is **partitioned**, a distributed system must give up either consistency or availability. *Pick two of three* is misleading. Networks do fail, so P is not a choice. The choice is C or A, **while the network is broken**.

- **CP**: MongoDB with majority writes, HBase, etcd. The smaller side stops taking writes.
- **AP**: Cassandra and DynamoDB in their usual settings. Every side keeps answering; differences are settled afterwards.

A single MySQL server is not distributed, so CAP says nothing about it.

**PACELC** adds the everyday part: *else*, when all is well, you still choose between **latency** and **consistency**. Waiting for a majority in another city takes time.

## Kinds of consistency

From strongest to weakest:

| | Promise |
|---|---|
| **Linearisable** | as if there were one copy; every read sees the latest write |
| **Causal** | you never see an answer before its question |
| **Read your writes** | you, at least, see what you did |
| **Eventual** | if writing stops, all copies end up the same |

## BASE

The playful opposite of ACID: **B**asically **A**vailable, **S**oft state, **E**ventually consistent.

```quiz
The C in CAP and the C in ACID: are they the same?
- Yes
- No *
---
In ACID it means that your rules hold, such as foreign keys and checks. In CAP it means that all copies show the same latest value. A favourite trick question.
```
```quiz
The number of likes on a post differs for a few seconds between two users. Is that acceptable?
- Yes, eventual consistency is fine here *
- No
---
Ask what a wrong answer costs. For likes, nothing. For the last seat on a flight, a lot.
```

```recall
What does the CAP theorem say?
---
When a network partition happens, a distributed system must choose between staying consistent and staying available. It cannot keep both.
```
```recall
What is eventual consistency?
---
If no new writes arrive, all copies end up with the same value. Until then reads may differ.
```
```recall
Is the C of CAP the C of ACID?
---
No. ACID's consistency is about your data's rules. CAP's is about every copy showing the latest write.
```
