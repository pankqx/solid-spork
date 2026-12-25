# Security

Baori is a static site. There is no server, no account and no tracking.

- **Data**: progress stays in the browser's `localStorage` under `baori`. A backup is a JSON file the learner saves; a loaded file is checked and cleaned field by field before it replaces anything.
- **What learners type** is parsed and run by Baori's own interpreters. There is no `eval` and no `new Function`. Runaway queries and loops are stopped by step limits.
- **Content security policy**: scripts, styles, fonts and requests only from the site itself, plus one hashed inline script that sets the theme. `scripts/prerender.mjs` writes it into every page, and `npm run test:e2e` fails if anything is blocked. GitHub Pages cannot send headers, so it is a `<meta>` tag, without `frame-ancestors`.
- **HTML from Markdown** is inserted as HTML. It comes only from this repository's `content/`, never from learners.

Found a problem? Open an issue on the repository.
