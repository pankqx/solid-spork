# How to add a lesson

A lesson is one Markdown file in `content/course/NN-level/NN-step.md`. The numbers set the order and the rest of the name is the address. Then run `npm run check`: it runs every example, prediction and task, and tells you what is wrong.

```
---
title: Keep only some rows
db: mysql                      # mysql, mongo or none
world: college                 # the sample data (see below)
minutes: 7
blurb: One sentence under the title.
setup: |
  CREATE INDEX by_city ON students (city);
---
Ordinary Markdown.
```

## Blocks

Each block is a fenced code block with a special name. Parts are split by a line that starts with `---`.

| Block | What it does |
|---|---|
| ` ```sql run ` or ` ```js run ` | An example the reader can edit and run. Add `error` if it must fail |
| ` ```sql `, ` ```js `, ` ```text `, ` ```bash ` | Code that is only shown |
| ` ```predict ` | Question `---` code `---` choices `---` why. The reader guesses first |
| ` ```quiz ` | Question and choices `---` why |
| ` ```task ` | Something to write. See below |
| ` ```recall ` | Question `---` answer. Joins the reader's memory deck. At least two in each lesson |
| ` ```sessions level=READ COMMITTED ` | Two sessions, with lines that begin `A:` or `B:` |
| ` ```note `, ` ```trap `, ` ```real ` | A remark, a common mistake, something from working life |
| ` ```sim btree max=3 keys=1,2,3 ` | A simulator: btree, normal, schedule, crash, buffer, shard, election, sessions |

Choices begin with `- `, and the right one ends with ` *`. If it ends with ` *rows` or ` *value`, the test also checks that the number of rows or the value is really what the query gives.

A task:

````
```task
Show the **name** of students from Mangaluru.
--- starter
SELECT
--- answer
SELECT name FROM students WHERE city = 'Mangaluru';
--- hint
A condition goes after WHERE.
--- also
INSERT INTO students (id, name, city) VALUES (99, 'Extra', 'Mangaluru');
--- must
where
--- ban
limit
--- why
Shown after it is solved.
```
````

Only `answer` and one `hint` are required. A task is checked by running it, never by comparing text, so any correct query passes. `also` adds rows and checks again, which stops answers that only fit the data on screen. `must` and `ban` hold regular expressions; use them only when the method is the point.

## Sample data

MySQL: `college`, `shop`, `league`, `bank`, `rides` (6000 rows, for indexes), `empty`. MongoDB: `films`, `bazaar`, `trips` (3000 documents), `blank`. They are defined in `src/content/worlds.ts` and `mongo-worlds.ts`.

## Style

Simple English and short sentences. Say why before how. One new idea in each lesson. Show the mistake, not only the right way. Real numbers, checked by running them.

## Other content

- **Problems**: `content/problems/*.md`. A `## Title | easy | shop` heading with one task under it.
- **Projects**: `content/projects/*.md`. Like a lesson, but each task starts where the last one ended.
- **Interview deck**: `content/interview/*.md`. Recall blocks only.
- **Phrasebook**: `src/content/phrasebook.ts`.
