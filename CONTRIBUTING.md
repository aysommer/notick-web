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

The browser suite checks the production build.

```sh
npx playwright install chromium
npm run test:e2e
```

Playwright starts its own local preview and uses isolated browser contexts. Set
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an existing compatible Chromium binary.
GitHub Actions runs lint, formatting, the build, and the browser suite.

Keep documentation, comments, and commit messages in English. Use feature
barrel files for imports from other features. Give each commit one purpose and
use an imperative subject.
