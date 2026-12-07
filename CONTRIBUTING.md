# Contributing

Use Node.js 24 and install the locked dependencies with `npm ci`. Start the app
with `npm run dev`. A fresh development origin starts with example notes. A
fresh production origin starts empty.

Run these checks before opening a change:

```sh
npm run build
npm run lint
npm run format:check
```

Use `npm run preview` to check the production build. For changes to persistence,
verify that a note survives an immediate reload, stale edits in a second tab
produce a warning, and a JSON export restores the same notes and folders. Use
a separate browser profile or origin for test data.

Keep documentation, comments, and commit messages in English. Use feature
barrel files for imports from other features. Give each commit one purpose and
use an imperative subject.
