---
title: Third normal form and BCNF
db: none
minutes: 11
blurb: "The key, the whole key, and nothing but the key."
---
## 3NF

employees(**id**, name, dept_id, dept_name). The key is one column, so 2NF is safe. But `dept_name` depends on `dept_id`, which depends on `id`. The fact about the department is stuck to every employee. This is a **transitive dependency**.

A table is in **3NF** if for every dependency X → A (that is not trivial), at least one is true:

- X is a super key, **or**
- A is prime (part of some candidate key).

Cure: move dept_id → dept_name to its own table.

## BCNF

Boyce-Codd normal form drops the second excuse: **every X must be a super key**. Nearly every 3NF table is also in BCNF. The exceptions have overlapping candidate keys.

The classic one: a student has one tutor for each subject, and each tutor teaches one subject.

- (student, subject) → tutor
- tutor → subject

Keys: (student, subject) and (student, tutor). Is tutor → subject allowed? *tutor* is not a super key. But *subject* is prime, so 3NF says yes and BCNF says no. The harm is real: that Dr. Rao teaches Physics is written once for each student.

```sim normal example=Student_and_tutor
```

Splitting into (tutor, subject) and (student, tutor) reaches BCNF. But look at the note under the split: no single table can now check (student, subject) → tutor. You gave up **dependency preservation**. In practice people often stop at 3NF for that reason.

| Form | Rule it adds | What it removes |
|---|---|---|
| 1NF | one value per box | lists |
| 2NF | no partial dependency | facts about half the key |
| 3NF | no transitive dependency, unless A is prime | facts about something else |
| BCNF | every determinant is a super key | the last excuse |

```quiz
orders(order_id, customer_id, customer_city, total), key order_id. What is the highest normal form?
- 1NF
- 2NF *
- 3NF
- BCNF
---
One-column key, so 2NF holds. But customer_id → customer_city, customer_id is not a super key and customer_city is not prime. That breaks 3NF.
```
```quiz
Which statement is true?
- Every 3NF table is in BCNF
- Every BCNF table is in 3NF *
- They are the same thing
---
BCNF is stricter.
```

```recall
Define 3NF.
---
For every non-trivial X → A, X is a super key or A is a prime attribute.
```
```recall
How does BCNF differ from 3NF?
---
BCNF demands that every determinant is a super key, with no exception for prime attributes. A BCNF split may lose dependency preservation.
```
```recall
What is a transitive dependency?
---
A non-key attribute that depends on another non-key attribute: id → dept_id → dept_name.
```
