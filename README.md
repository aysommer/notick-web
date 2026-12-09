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

## Google sign-in

Register a web app in Firebase and enable the Google provider under Firebase
Authentication. Copy `.env.example` to `.env.local` and fill in the
`VITE_FIREBASE_*` entries from the web app configuration. For Vercel, add the
same entries to the Production environment and create a new build.

In Firebase Authentication, add the app's hostname to Authorized domains.
Add `localhost` for local development if it is missing. In Notick, open
**Settings → Account** to sign in or out. Without Firebase configuration,
the Account section is hidden.

## Cloud workspaces

Create a Firestore database and deploy the owner-only rules and index exemptions
before enabling cloud workspaces for a Firebase project:

```sh
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

After signing in, use **Settings → Copy local pages** to copy pages into the
account. Notick keeps the guest workspace and a separate local cache per account
in IndexedDB. Pending changes are retried when connectivity returns. If the
cloud workspace and the local workspace diverge, **Settings → Conflicting
versions** lets you recover changed pages as copies or download the full backup.

For local Firebase checks, start the Auth and Firestore emulators with
`npx firebase-tools emulators:start --only auth,firestore --project demo-notick`.
Use a demo Firebase web config and set `VITE_FIREBASE_USE_EMULATORS=true`
when running the Vite development server. Production builds ignore that flag.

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

## Workspace

Folders can be nested up to ten levels, with a top-level folder counting as
level one. Drag items in the sidebar to move or reorder them. Deleted items
can be restored from Trash. Use the item menu to copy a note or folder URL. In a note, choose
**Link** from the slash menu or use **Insert link** in a block’s actions.
These links open existing items on the same origin and browser profile.

Use **Search** in the header or press Ctrl+K (Cmd+K on macOS) to search titles,
block text, and folder names. Results highlight matching words.

### Favorites, recent pages, and tags

Use **Add to favorites** in a page's actions to pin it on Home and in the
sidebar. Home also lists recently opened pages for the current browser and
account. Add tags under a page's title, manage names and colors on Home, or
select tags in Search to show pages that have all selected tags. Tag colors are
shared across pages. Favorites, tags, and their colors are included in backups
and cloud sync.

### Page actions and navigation

Use **Duplicate page** to copy a page beside the original. **Save as template**
captures the current title, icon, tags, and blocks. Open the template picker
beside **New page** to create a page from a saved template or delete a template.

**On this page** lists the page’s headings, including headings inside collapsed
blocks. Choose **Copy block link** in a block’s menu to jump straight to that
block from a URL. Anyone opening the link needs access to the page in their
workspace.

## Settings and backups

Open **Settings** over the current page to choose English or Russian, a light
or dark theme, and one of three font sizes. Preferences are saved in the
current browser. Choose **Export** or **Import** and then choose a format.

Export the workspace as JSON or Markdown. Both formats preserve folders,
notes, templates, and Trash. The Markdown export includes a readable outline followed by
note content. Keep the metadata comments to reimport it as a workspace. If you
edit a note’s Markdown section, the import rebuilds that note’s blocks from
the edited text. A plain Markdown file is imported as a new note at the root.

Importing a workspace backup replaces the current workspace after confirmation.
The app supports backups using schema version 1.

IndexedDB migrates existing workspaces in place. The workspace list loads
metadata first, and each page loads its blocks when opened. Existing
`localStorage` data is copied on first load, with the original entry retained.

Open **Version history** in a page menu to preview and restore an earlier
title, icon, and blocks. Restoring also saves a copy of the current content.
Edits within one minute share a checkpoint, and each page retains up to 30
versions on this device. JSON and Markdown exports contain the current
workspace. Local version history is stored separately from backups and cloud
sync.

## Install and use offline

Open **Settings → App → Install Notick** on an HTTPS deployment. On iPhone or
iPad, open Notick in Safari and use **Share → Add to Home Screen**. Wait for
**Available offline** after the first online visit. The installed app can
reopen and edit pages stored in the workspace on that device. Changes in a
signed-in workspace sync when the app is open again with a connection.

When **Notick update ready** appears, choose **Update and reload**. If other
Notick windows are open, close them before retrying. The app saves edits in
IndexedDB before reloading. The service worker caches the app files, and
Firebase requests continue to go through the Firebase SDK.

## Development

See [architecture](ARCHITECTURE.md) for storage and editor behavior and
[CONTRIBUTING.md](CONTRIBUTING.md) for local checks.

## Roadmap

The stage-by-stage plan lives outside the repository: `../notick-docs/ROADMAP.md`.
