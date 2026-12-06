import { onCleanup, onMount } from 'solid-js';
import { RouterProvider } from '@tanstack/solid-router';
import { router } from '@/routes/router';
import { Sidebar } from '@/sidebar';
import { useNotesStore, flushStorage, loadStoredDocument } from '@/store';
import { createEmptyDocument, createSeedDocument } from '@/services';

/** Route-independent app frame: sidebar shell + routed main area. */
function AppShell() {
  return (
    <div class="flex h-screen w-full overflow-hidden bg-base-100 text-base-content">
      <Sidebar />
      <main class="relative flex h-full min-w-0 flex-1 flex-col bg-base-100">
        <RouterProvider router={router} />
      </main>
    </div>
  );
}

export function App() {
  const hydrate = useNotesStore((s) => s.hydrate);

  onMount(async () => {
    const stored = await loadStoredDocument();
    if (stored) {
      hydrate(stored.notes, stored.folders);
      return;
    }
    // First run: demo content in development, an empty document in production.
    const doc = import.meta.env.DEV ? createSeedDocument() : createEmptyDocument();
    hydrate(doc.notes, doc.folders);
  });

  // Persist queued writes before the page goes away; the debounce window
  // would otherwise drop the last edit on a fast reload.
  const flushOnHide = () => void flushStorage();
  window.addEventListener('pagehide', flushOnHide);
  onCleanup(() => window.removeEventListener('pagehide', flushOnHide));

  return <AppShell />;
}
