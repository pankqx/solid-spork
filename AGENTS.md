# AGENTS.md: Baori, a course on MySQL, MongoDB and database internals

Instructions for AI coding agents working in this repository. People can read it too.

## What this is
A course in 13 levels with two database engines written in TypeScript that run in the browser. No server, no accounts, no tracking.

## Stack
React + TypeScript + Vite, React Router, three.js (only for the stepwell on the landing page), hand-written CSS. Lessons are Markdown, turned into data at build time by `scripts/course-meta.mjs`.

## Run it
```bash
npm install
npm run dev
npm test             # content, puzzles, simulators
npm run test:real    # compares with real MySQL 8.4 and MongoDB 7 (see README)
npm run build && npm run test:e2e
```

## Layout
- `content/`: lessons, problems, projects, interview deck
- `src/engine/sql`, `src/engine/mongo`: the engines
- `src/content/`: sample data, answer checking, phrasebook
- `src/brain/`: puzzles. `src/store/`: progress, spaced recall
- `src/sims/`: simulators. `src/well/`: the 3D stepwell
- `src/pages/`, `src/ui/`: screens and parts
- `tests/`, `tests/real/`, `e2e/`: tests

## Project rules
- New lessons follow HOW-TO-ADD-A-LESSON.md. Everything a lesson claims must be shown by running it.
- When an engine and a real server disagree, the real server is right. Add the case to `tests/real/` and fix the engine.
- Design: no rounded corners, stepped notches, the thirteen depth colours, rani pink for action, turquoise only for water, memory and success. Text keeps a contrast of at least 4.5 to 1, by day and by night.
- Never use `eval` or `new Function` on what the learner types. No outside requests: the content security policy blocks them.
- Progress lives in `localStorage` under `baori`. Do not rename a step's file: its address and the learner's progress depend on it.

## Owner rules (same in every one of Pankaj's repos)

### Git identity: hard rule
- Author every commit as the owner only:
  ```bash
  git config user.name "Pankaj"
  git config user.email "pankqx@gmail.com"
  ```
- Never commit with `17rhytms@gmail.com` or any other email.
- No `Co-Authored-By` lines, no "Generated with ..." lines, no AI or tool names and no session links in commit messages, PR titles or PR descriptions.
- Small commits with plain messages that say what changed. Never push a broken build to `main`.

### Safety
- Never commit secrets: `.env` files, API keys, tokens, passwords.
- Do not commit `node_modules/`, build output, caches or editor junk.
- Do not add a dependency without saying what it does and why it is needed.

### Working with Pankaj
- When he asks how something works or asks for help with a step, explain it in plain English and give a hint first. Write the full solution only when he asks for it.
- Prefer readable code over clever code. Add a short comment where the reason is not obvious.
- Update the README when setup or behaviour changes.
