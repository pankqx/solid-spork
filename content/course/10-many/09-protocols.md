---
title: How databases keep it safe
db: none
minutes: 9
blurb: Two-phase locking, timestamps, and checking at the end.
---
A database cannot draw a graph for every schedule afterwards. It follows a **protocol** that makes bad schedules impossible.

## Two-phase locking (2PL)

1. **Growing phase**: a transaction may take locks but not release any.
2. **Shrinking phase**: once it releases one, it may take no more.

Any schedule made this way is conflict serialisable. Deadlocks are still possible.

| Variant | Rule | Gives |
|---|---|---|
| Basic 2PL | as above | serialisable |
| Strict 2PL | keep **exclusive** locks until the end | also cascadeless |
| Rigorous 2PL | keep **all** locks until the end | the same, and simpler |
| Conservative 2PL | take all locks before starting | no deadlocks |

InnoDB holds its row locks until commit, which is why it behaves like strict 2PL for writes, and adds MVCC so that plain reads need no locks.

## Timestamps

Each transaction gets a timestamp when it starts. Each item remembers the newest timestamps that read and wrote it. If an old transaction tries to write something a newer one has already read, it is too late, so it is rolled back and restarted. No waiting, so no deadlocks; but restarts.

**Thomas's write rule** saves some restarts: if a newer transaction has already **written** the item, the old write would be overwritten anyway, so just skip it.

For deadlocks, timestamps give two classic schemes:

- **Wait-die**: an older transaction waits for a younger one; a younger one that wants an older one's lock **dies**.
- **Wound-wait**: an older transaction **wounds** (rolls back) the younger one; a younger one waits.

In both, the older one survives, so nobody starves.

## Validation (optimistic)

Work on private copies: read, **validate**, write. Just before committing, check whether anyone changed what you read. MongoDB's storage engine, WiredTiger, works like this for documents: on a clash, one operation gets a write conflict and tries again.

```quiz
Which one can **never** deadlock?
- Strict 2PL
- Timestamp ordering *
- Rigorous 2PL
---
Timestamp ordering never waits, so there can be no circle of waiting. The price is rolling back and starting over.
```
```quiz
A transaction locks A, locks B, unlocks A, then locks C. Is that 2PL?
- Yes
- No *
---
Once it has unlocked something, the shrinking phase has begun, and it may not take C.
```

```recall
What are the two phases of 2PL, and what does it guarantee?
---
A growing phase in which locks are only taken, then a shrinking phase in which they are only released. It guarantees conflict-serialisable schedules, but not freedom from deadlock.
```
```recall
What does strict 2PL add?
---
Exclusive locks are held until commit or rollback, so nobody reads uncommitted data and there are no cascading aborts.
```
```recall
Wait-die and wound-wait: who survives?
---
The older transaction, in both. In wait-die the younger requester dies; in wound-wait the older requester rolls back the younger holder.
```
