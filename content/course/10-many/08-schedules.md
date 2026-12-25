---
title: Is this mix safe?
db: none
minutes: 10
blurb: The theory behind it all, and a graph that answers the question.
---
A **schedule** is the order in which steps of several transactions really happened. We write r1(x) for "transaction 1 reads x" and w2(x) for "transaction 2 writes x".

A **serial** schedule runs them one after another. It is always correct, and slow. A mixed schedule is acceptable if it gives the **same result as some serial one**. That is being **serialisable**.

## Conflicts

Two steps **conflict** if they are from different transactions, touch the same item, and at least one is a write. The order of conflicting steps matters. The order of the others does not, so you can swap them.

| Pair | Conflict? |
|---|---|
| r1(x), r2(x) | no |
| r1(x), w2(x) | yes |
| w1(x), w2(x) | yes |
| w1(x), w2(y) | no |

## The precedence graph

Draw a dot for each transaction. For each conflict, draw an arrow from the one that went **first**. If there is **no cycle**, the schedule is **conflict serialisable**, and following the arrows gives the equal serial order.

```sim schedule s=r1(x)_r2(x)_w1(x)_w2(x)
```

That first example is the lost update. Two arrows, a circle, not safe. Try the others, then type your own.

```quiz
r1(a) r2(b) w1(b) w2(a). Is it conflict serialisable?
- Yes
- No *
---
r1(a) before w2(a) gives T1 → T2. r2(b) before w1(b) gives T2 → T1. A cycle.
```

## Two more words exams like

- **Recoverable**: if T2 read something T1 wrote, T2 commits only **after** T1. Otherwise T1 could abort when it is too late to undo T2.
- **Cascadeless**: T2 reads only **committed** data, so one abort never pulls down others. Every cascadeless schedule is recoverable.

```quiz
w1(x) r2(x) c2 a1: T2 reads T1's write, commits, and then T1 aborts. What is this schedule?
- Recoverable
- Not recoverable *
---
T2 has committed a decision based on a value that never existed, and a commit cannot be undone.
```

```note
**View serialisable** is a wider class that also allows some schedules with "blind" writes. Testing for it is NP-complete, so databases use conflicts.
```

```recall
When do two operations conflict?
---
When they belong to different transactions, use the same item, and at least one of them is a write.
```
```recall
How do you test for conflict serialisability?
---
Draw the precedence graph: an arrow from the earlier to the later transaction for each conflict. No cycle means it is conflict serialisable.
```
```recall
What does recoverable mean for a schedule?
---
A transaction commits only after every transaction whose data it read has committed.
```
