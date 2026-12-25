---
title: What decides what
db: none
minutes: 9
blurb: A functional dependency is a promise about your data. All of normalisation grows from it.
---
If I know your roll number, I know your name. If I know your name, I do not know your roll number, because two people can share a name.

We write **roll → name** and say *roll determines name*. This is a **functional dependency** (FD): any two rows with the same roll must have the same name.

It is a rule about the **world**, not a pattern you find in today's rows. Perhaps no two of your students share a birthday yet. That does not make birthday → name true.

```quiz
A table of flight bookings has pnr, passenger, flight_no, date, seat. Which dependency is a sensible rule?
- flight_no, date, seat → passenger *
- passenger → seat
- date → flight_no
---
On one flight, on one day, one seat belongs to one passenger. A passenger flies many times in many seats.
```

## Armstrong's rules

Three rules let you find every dependency that follows from the ones you know.

- **Reflexivity**: a set determines its parts. {A, B} → A. Always true, so it is called **trivial**.
- **Augmentation**: if A → B, then A, C → B, C.
- **Transitivity**: if A → B and B → C, then A → C.

From them come handy shortcuts: **union** (A → B and A → C give A → BC), **decomposition** (A → BC gives A → B and A → C) and **pseudo-transitivity**.

## Closure

The **closure** of a set, written A⁺, is everything it determines. Start with the set, and use every dependency whose left side you already have, until nothing new appears.

For A → B, B → C, CD → E:

- A⁺: start with A. A → B adds B. B → C adds C. CD → E needs D, which we do not have. So A⁺ = {A, B, C}.
- AD⁺ = {A, B, C, D, E}. That is everything, so AD is a super key.

Try it here. Type a set in *Closure of*, and change the dependencies.

```sim normal example=Classic_R(A,B,C,D,E)
```

```quiz
R(A, B, C, D) with A → B, B → C, C → D. Which is a candidate key?
- A *
- AB
- D
---
A⁺ = ABCD. AB also reaches everything but B is not needed, so AB is only a super key.
```

```recall
What does X → Y mean?
---
Any two rows that agree on X must agree on Y. X functionally determines Y.
```
```recall
How do you compute the closure X⁺?
---
Start with X. Repeatedly add the right side of any dependency whose left side is already inside. Stop when nothing changes.
```
```recall
Name Armstrong's three axioms.
---
Reflexivity, augmentation and transitivity.
```
