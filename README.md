# notick (web)

A notes app that runs in the browser. Notes are made of blocks and organized into
folders. The workspace stays in this browser in IndexedDB. JSON backups can be
used to move data between browsers.

## Stack

- Vite, TypeScript, SolidJS 1.9
- daisyUI 5 on Tailwind CSS 4
- TanStack Router (code-based routes, lazy chunks)
- TanStack Virtual for long sidebar lists and MiniSearch for full-text search
- zustand with the `solid-zustand` bridge

Solid 2 and TypeScript 7 upgrades are deferred; see the roadmap (kept outside the
repository, next to it: `../notick-docs/ROADMAP.md`).

## Getting started

```sh
npm install
npm run dev        # dev server
npm run build      # type-check + production build
npm run preview    # preview the production build
npm run lint       # eslint
npm run format     # prettier --write
```

## Project structure

Each feature lives in its own folder and exposes its public API through `index.ts`:

```
src/
  app/          # app shell, topbar, global styles, theme tokens
  controls/     # reusable primitives: button, icon, tooltip, search-input
  blocks/       # block registry
  editor/       # block editor and keyboard commands
  routes/       # route tree and lazy route registration
  sidebar/      # search, folder tree, note list
  store/        # zustand stores
  services/     # persistence, backups, search, IDs
  types/        # domain types
  views/        # route-level views: home, folder
  workspace/    # workspace actions and backup dialogs
```

A folder is imported only through its `index.ts`; internal files are private.

## Data model

The exported JSON shape is `{ version, notes, folders }`. The `version` field is a
schema version for future migrations. Types are in `src/types/index.ts`.

## Backups

Open **Workspace backup** in the sidebar to download a JSON file with all notes
and folders. Importing a backup replaces the current workspace after confirmation.
The app supports backups using schema version 1.

Existing browser data is copied from `localStorage` into IndexedDB on first load.
The original entry remains as a legacy copy. Use **Export JSON** for a current
backup.

## Development

See [architecture](ARCHITECTURE.md) for storage and editor behavior and
[CONTRIBUTING.md](CONTRIBUTING.md) for local checks.

## Roadmap

The stage-by-stage plan lives outside the repository: `../notick-docs/ROADMAP.md`.
