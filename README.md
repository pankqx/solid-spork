# Baori

**Databases, all the way down.** Learn MySQL, MongoDB and how databases work inside, by running them in your browser. From "what is a table" to storage engines, crash recovery, replication and sharding. No sign-up, nothing to install.

![The Baori landing page: a stepwell going down to the water](public/share.png)

A *baori* is a stepwell: you walk down flight after flight of steps until you reach the water. Chand Baori in Rajasthan has thirteen storeys, and so does this course. A database index is a stepwell too.

## What is inside

| | |
|---|---|
| **The well** | 13 levels, 109 steps. Every example runs, and every task is checked by running it on data the learner has not seen |
| **Lab** | MySQL and MongoDB side by side, with eight sample databases, a step-by-step view of each query, plans and error messages |
| **Daily dip** | Spaced recall, plus 12 kinds of puzzle that make you run queries, trees and schedules in your head |
| **Practice** | 42 problems with hints, and an interview deck |
| **Simulators** | B+tree, two sessions, crash and recovery, serializability, normal forms, buffer pool, shard keys, elections |
| **Projects** | A mess ledger, seat booking that never sells twice, cricket analytics, a food delivery backend |
| **Phrasebook** | The same thought in SQL and in MongoDB |

**Depth** is what you have learned. **Water** is what you still remember: it falls when you stay away and rises when you come back. Before running a query you say what will happen and how sure you are, and Baori shows you over time whether you are as right as you feel.

## How it works

Baori contains two database engines written from scratch in TypeScript, which run inside the page:

- `src/engine/sql`: a MySQL engine with a parser, a planner with `EXPLAIN`, joins, window functions, recursive CTEs, MVCC, row and gap locks, deadlock detection, all four isolation levels, triggers, procedures and cursors.
- `src/engine/mongo`: a MongoDB engine with a safe shell (no `eval`), queries, updates, aggregation, indexes and `explain`.

They are compared with real MySQL 8.4 and MongoDB 7 servers: the lessons' own queries, about 280 extra ones, and two sessions stepping on each other. If a lesson says something a real server would not do, a test fails.

## Run it

You need Node 24.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # every example, prediction, task, problem, puzzle and simulator
npm run build        # the site, as plain files in dist/
npm run preview      # serves dist/ the way GitHub Pages does
npm run test:e2e     # opens all pages of dist/ in Chrome
```

To compare with real servers:

```bash
docker run -d --name baori-mysql -p 3307:3306 -e MYSQL_ALLOW_EMPTY_PASSWORD=yes mysql:8.4
docker run -d --name baori-mongo -p 27018:27017 mongo:7
npm run test:real
```

## Put it online

`.github/workflows/deploy.yml` tests, builds and publishes on every push to `main`. Once, in the repository: **Settings → Pages → Source: GitHub Actions**.

If you rename the repository or use your own domain, change `BASE_PATH` in `.github/workflows/tests.yml` (`/` for a domain of your own) and set `SITE_URL`, which is used for the sitemap and link previews.

## Add a lesson

See [HOW-TO-ADD-A-LESSON.md](HOW-TO-ADD-A-LESSON.md). A lesson is one Markdown file.

---

Developed by K S Pankaj. MySQL is a trademark of Oracle, and MongoDB is a trademark of MongoDB, Inc. Baori is not connected with either company.
