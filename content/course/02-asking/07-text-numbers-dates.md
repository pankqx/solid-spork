---
title: Text, numbers and dates
minutes: 9
blurb: The small functions you will reach for every day.
---
## Text

```sql run
SELECT name,
  UPPER(name) AS shout,
  CHAR_LENGTH(name) AS letters,
  SUBSTRING_INDEX(name, ' ', 1) AS first_name,
  CONCAT(name, ' from ', city) AS line
FROM students WHERE id IN (1, 12);
```

Look at Vikram's last column. `CONCAT` with a NULL gives NULL. `CONCAT_WS(', ', a, b)` skips the NULLs instead.

```note
`LENGTH` counts **bytes** and `CHAR_LENGTH` counts **characters**. `LENGTH('नमस्ते')` is 18, while `CHAR_LENGTH('नमस्ते')` is 6. For anything a person reads, you want `CHAR_LENGTH`.
```

## Numbers

```sql run
SELECT 7 / 2, 7 DIV 2, 7 % 2, ROUND(3.456, 2), CEIL(3.1), FLOOR(3.9);
```

`/` gives a decimal, `DIV` throws the fraction away, and `%` is the remainder.

## Dates

```sql run
SELECT name, joined,
  YEAR(joined) AS y,
  DATE_FORMAT(joined, '%d %b %Y') AS pretty,
  DATEDIFF('2026-01-01', joined) AS days,
  joined + INTERVAL 3 YEAR AS finishes
FROM students WHERE id < 4;
```

`NOW()` is the date and time now, `CURDATE()` is today.

```predict
What is one month after 31 January 2025?
---
SELECT DATE_ADD('2025-01-31', INTERVAL 1 MONTH);
---
- 2025-03-03
- 2025-02-28 *value
- An error
---
February has no 31st, so MySQL uses its last day. Remember this when you write subscriptions that renew every month.
```

```task
Show each student's **first name in capitals** as **first_name** and the **year they joined** as **year**, ordered by student `id`.
--- starter
SELECT
FROM students
ORDER BY id;
--- answer
SELECT UPPER(SUBSTRING_INDEX(name, ' ', 1)) AS first_name, YEAR(joined) AS year FROM students ORDER BY id;
--- hint
Functions can go inside functions: `UPPER(SUBSTRING_INDEX(...))`.
```

```recall
What is the difference between LENGTH and CHAR_LENGTH?
---
LENGTH counts bytes, CHAR_LENGTH counts characters. They differ for Hindi, emoji and anything outside plain English letters.
```
```recall
What does <code>CONCAT('a', NULL)</code> give, and how do you avoid it?
---
NULL. Use CONCAT_WS, which skips NULLs, or wrap the value in COALESCE.
```
