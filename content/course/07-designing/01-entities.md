---
title: From words to things
db: none
minutes: 10
blurb: Design starts on paper, with nouns and verbs.
---
A hostel manager tells you:

> *"We have **rooms**. Each room is in a **block** and has some **beds**. A **student** stays in one room. Students **raise** **complaints** about their room, and a **warden** looks after each block."*

An **entity-relationship (ER) model** turns that into three kinds of pieces.

- **Entity**: a thing you keep facts about. Usually a noun: Student, Room, Block, Complaint, Warden.
- **Attribute**: one fact about it: name, bed count, date.
- **Relationship**: a link between entities. Usually a verb: *stays in*, *raises*, *looks after*.

## How many on each side?

This is **cardinality**, and it decides where the keys go. Ask it in both directions.

| Question | Answer | So |
|---|---|---|
| A student stays in how many rooms? | one | |
| A room holds how many students? | many | one to many |
| A block has how many wardens? | one | |
| A warden has how many blocks? | one | one to one |

Also ask **must there be one?** Every complaint must come from a student: that is **total participation**, drawn as a double line, and it becomes `NOT NULL`. A room may be empty: **partial participation**.

## Attributes come in kinds

| Kind | Example | In a table |
|---|---|---|
| Simple | bed count | a column |
| Composite | address: street, city, PIN | one column for each part |
| Multivalued | phone numbers | a table of its own |
| Derived | age | not stored; worked out from the date of birth |
| Key | roll number | the primary key, underlined in the drawing |

## Weak entities

A bed numbered 2 means nothing without its room. It has no key of its own. It is a **weak entity**, and its key borrows the owner's: `(room_id, bed_no)`.

```quiz
A bank account has several nominees, and each nominee is known only by their name within that account. What is Nominee?
- A strong entity
- A weak entity *
- A derived attribute
---
The name identifies a nominee only inside one account. The key is (account_id, nominee_name), and deleting the account deletes its nominees.
```
```quiz
"Each driver may drive several buses, and each bus is driven by several drivers in different shifts." What is the cardinality?
- One to many
- Many to many *
- One to one
---
Many on both sides. The shift belongs to the pair, not to the driver or the bus, so it will live in the linking table.
```

```note
**Extended ER** adds **specialisation**: a Person is a Student or a Professor, each with extra attributes. And **aggregation**: treating a relationship as a thing, so that something else can be linked to it.
```

```recall
What are entity, attribute and relationship?
---
An entity is a thing you store facts about, an attribute is one of those facts, and a relationship links entities.
```
```recall
What is a weak entity?
---
One that cannot be identified by its own attributes alone. Its key includes the key of its owner, and it cannot exist without it.
```
```recall
What does total participation become in a table?
---
A NOT NULL foreign key: every row must take part in the relationship.
```
