---
title: Why the data is split up
minutes: 7
blurb: One big table looks simpler. It is not.
---
Suppose every enrolment were stored with everything about it in one row.

```sql run
SELECT s.name, s.city, c.title, c.credits, e.marks
FROM enrollments e
JOIN students s ON s.id = e.student_id
JOIN courses c ON c.id = e.course_id
ORDER BY s.name, c.title;
```

Now imagine that this result were the only table. Three problems, called **anomalies**, appear.

- **Update anomaly.** Priya moves. Her city is written on three rows. Miss one, and the database says two different things.
- **Insert anomaly.** A new course has no students yet. There is no row to put it in.
- **Delete anomaly.** Divya and Fatima are the only ones in Accounting. If both leave, the course itself disappears with them.

So each kind of thing gets its own table, and a row in one points to a row in another by its key.

- `enrollments.student_id` holds a value of `students.id`. It is a **foreign key**.
- The database checks it. You cannot enrol a student who does not exist.

```sql run error
INSERT INTO enrollments VALUES (99, 101, 50, '2025-08-10');
```

## One, many, and many to many

- A department has many students, a student has one department: **one to many**. The key goes on the "many" side, `students.dept_id`.
- A student takes many courses and a course has many students: **many to many**. Neither table can hold the link, so a third one does: `enrollments`. Its primary key is the pair.

```quiz
Each hostel room has at most one warden-in-charge, and a warden looks after several rooms. Where does the foreign key go?
- In `wardens`, as `room_id`
- In `rooms`, as `warden_id` *
- In a third table
---
The room is on the "many" side, so each room remembers its one warden.
```
```quiz
An actor can be in many films and a film has many actors. What do you need?
- `actor_id` in films
- A third table with film_id and actor_id *
- Two foreign keys, one in each table
---
A linking table (also called a junction or bridge table) has one row per pair. It is also the natural home for facts about the pair, such as the role played.
```

```recall
What are the update, insert and delete anomalies?
---
Update: a repeated fact must be changed in many rows and can end up inconsistent. Insert: a fact cannot be stored without an unrelated one. Delete: removing one fact removes another by accident.
```
```recall
How do you store a many-to-many relationship?
---
With a third table that holds a foreign key to each side. Its primary key is usually the pair.
```
