---
title: Choosing a new leader
db: none
minutes: 10
blurb: The primary is silent. Is it dead, or is the network cut? And who decides?
---
A MongoDB **replica set** is usually three servers. They send each other a heartbeat every two seconds. If the primary is silent for about ten, the others hold an **election**. A node needs votes from a **majority** of the set to win, and nodes vote only for someone whose log is at least as new as their own.

Kill the primary in the middle of a write and see what survives:

```sim election
```

Try this order:

1. *Write with w: 1*. Before the others catch up, **kill node 1**.
2. Another node wins. Bring node 1 back.
3. Its last write is **rolled back**, although the client was told it was saved.
4. Reset, and do the same with *w: "majority"*.

## Why a majority?

If the network splits a set of three into 1 and 2, only the side with 2 can elect a primary. The lonely side steps down. Two primaries at once, called **split brain**, would accept different writes that nobody could put back together. That is also why sets have an **odd** number of members: four survive the loss of only one, the same as three.

| Members | Majority | Can lose |
|---|---|---|
| 3 | 2 | 1 |
| 4 | 3 | 1 |
| 5 | 3 | 2 |

## Three dials

- **Write concern**: how many must confirm. `w: 1`, or `w: "majority"`, the default since MongoDB 5.0.
- **Read concern**: `"local"` may show data that could be rolled back; `"majority"` never does.
- **Read preference**: read from the primary (the default) or from a secondary, if a little old is fine.

```quiz
A set of five loses three nodes. What can clients still do?
- Read and write as usual
- Read, if they allow secondaries; no writes *
- Nothing at all
---
Two of five is not a majority, so there is no primary. The survivors can still answer reads that accept a secondary.
```

```note
This way of agreeing on a leader and a log is called **consensus**. MongoDB's protocol is based on **Raft**; MySQL Group Replication uses a relative of **Paxos**. Raft is a joy to read about when you have an evening.
```

```recall
Why does an election need a majority?
---
So that two groups cut off from each other can never both elect a primary. At most one side can hold a majority.
```
```recall
What does w: "majority" guarantee?
---
The write is confirmed only after a majority of members have it, so it cannot be rolled back by an election.
```
```recall
How many failures can a replica set of 5 survive?
---
Two. Three members are still a majority.
```
