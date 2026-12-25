---
title: Finding every key
db: none
minutes: 9
blurb: A method that works in the exam hall and at the whiteboard.
---
Given R and its dependencies, sort the attributes by where they appear:

1. **Only on left sides, or nowhere**: must be in **every** key. Nothing else can produce them.
2. **Only on right sides**: in **no** key.
3. **Both**: maybe.

Then take the closure of group 1. If it is everything, it is the only candidate key. If not, add attributes from group 3, one at a time, then two at a time, and test each closure.

## Worked example

R(A, B, C, D, E) with AB → C, C → D, D → B, and nothing about E.

- A is only on the left. E appears nowhere. So every key contains **AE**.
- AE⁺ = {A, E}. Not enough.
- Add B: ABE⁺ = A, B, E, then C, then D. Everything. **ABE** is a key.
- Add C: ACE⁺ = A, C, E, then D, then B. **ACE** is a key.
- Add D: ADE⁺ = A, D, E, then B, then C. **ADE** is a key.

Three candidate keys. An attribute in **any** candidate key is called **prime**: here A, B, C, D and E are all prime. You will need that word for 3NF.

```quiz
R(P, Q, R, S) with P → Q, R → S. What is the candidate key?
- P
- PR *
- PQRS
---
P and R never appear on a right side, so both must be in the key, and PR⁺ is everything.
```

## Minimal cover

A set of dependencies can say the same thing twice. A **minimal** (or canonical) **cover** is the smallest set that means the same:

1. Split right sides, so that each has one attribute.
2. Remove extra attributes on the left. In AB → C, if A⁺ already contains C, drop B.
3. Remove any dependency that the others already give you.

```quiz
{A → B, B → C, A → C}. Which one is redundant?
- A → B
- B → C
- A → C *
---
A → C follows from the other two by transitivity.
```

Check your own exercises with the machine:

```sim normal example=Student_and_tutor
```

```recall
Which attributes must be part of every candidate key?
---
Those that never appear on the right side of any dependency.
```
```recall
What is a prime attribute?
---
One that belongs to at least one candidate key.
```
```recall
What are the steps to a minimal cover?
---
One attribute on each right side, no extra attributes on any left side, no dependency that follows from the others.
```
