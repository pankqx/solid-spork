---
title: AND, OR, NOT
minutes: 8
blurb: Small words, and the source of a great many wrong answers.
---
`AND` needs both sides to be true. `OR` needs at least one. `NOT` turns a condition around.

```sql run
SELECT name, city, dept_id
FROM students
WHERE city = 'Mangaluru' AND dept_id = 4;
```

Now the famous mistake. We want students of department 1 who live in Kochi or Hyderabad.

```predict
Read it slowly. Whom does this really return?
---
SELECT name, city, dept_id
FROM students
WHERE dept_id = 1 AND city = 'Kochi' OR city = 'Hyderabad';
---
- Department 1 students from Kochi or Hyderabad
- Department 1 students from Kochi, plus everyone from Hyderabad *
- Everyone from both cities
---
`AND` binds tighter than `OR`, the way multiplication comes before addition. MySQL reads it as `(dept_id = 1 AND city = 'Kochi') OR city = 'Hyderabad'`. Here the two readings happen to give the same people, which is why this bug hides for months.
```

Brackets say what you mean, to MySQL and to the next person who reads it.

```sql run
SELECT name, city, dept_id
FROM students
WHERE dept_id = 1 AND (city = 'Kochi' OR city = 'Hyderabad');
```

## Turning conditions around

These two rules, De Morgan's laws, let you rewrite a `NOT`:

- `NOT (a AND b)` is `NOT a OR NOT b`
- `NOT (a OR b)` is `NOT a AND NOT b`

So "not (cheap and in stock)" means "expensive, or out of stock".

```task
From `students`, show the **name** of everyone in department **1 or 2** whose **cgpa is above 8**.
--- starter
SELECT name
FROM students
WHERE
--- answer
SELECT name FROM students WHERE (dept_id = 1 OR dept_id = 2) AND cgpa > 8;
--- hint
Put the `OR` part in brackets.
--- also
INSERT INTO students (name, city, dept_id, joined, cgpa) VALUES ('Low', 'Pune', 1, '2025-01-01', 5), ('Else', 'Pune', 3, '2025-01-01', 9);
```

```recall
Which runs first, AND or OR?
---
AND. So <code>a OR b AND c</code> means <code>a OR (b AND c)</code>. Use brackets whenever you mix them.
```
```recall
Rewrite <code>NOT (x > 5 AND y = 2)</code> without the outer NOT.
---
<code>x &lt;= 5 OR y &lt;&gt; 2</code>. This is De Morgan's law.
```
