# Architecture

The Vite build serves a single HTML entry point. TanStack Router loads the home,
folder, and note views as separate chunks. The Vercel rewrite serves the entry
point for deep links, including when a user reloads a note or folder.

## State and editing

The notes store holds the versioned maps of notes and folders. The UI store
holds transient sidebar state and the search query. The block editor is scoped
to one note and keeps its undo history and toggle state locally. A note lists
all its blocks, and parent blocks reference their children in sibling order.

The sidebar uses MiniSearch to rank notes by title and block text. It keeps the
index in memory and updates affected entries when notes change. Sidebar lists
above 100 visible rows use TanStack Virtual. The editor keeps its inputs mounted
to preserve selection and composition across edits. Text-only edits keep the
same block layout and leave the sidebar tree intact.

## Persistence and backups

IndexedDB stores one workspace snapshot and its revision. On the first load the
adapter copies any existing `notick:doc:v1` document from localStorage in a
transaction. It leaves the old entry in place as a legacy copy. Later loads use
the IndexedDB snapshot.

Saves are coalesced over 250 ms. Each write checks the current revision in the
same transaction that writes the new snapshot. A tab based on an older revision
gets a conflict warning. Its in-memory edits are available through **Export JSON**.

When the document is hidden, the adapter flushes the write queue and temporarily
checks pending changes into sessionStorage for reload recovery. If the checkpoint
cannot be written, for example because the session storage quota is exhausted,
only the IndexedDB flush can preserve the pending write. If a newer revision in
another tab prevents automatic recovery, the app offers a recovery JSON download.

JSON backups use schema version 1. Import validates the file, checks its folder
and block references, and waits for the replacement transaction to commit before
it updates the UI. The undo history belongs to the editor session and is not part
of the backup.
