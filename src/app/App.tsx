import { onMount } from 'solid-js';
import { Sidebar } from '@/sidebar';
import { EditorShell } from '@/editor';
import { useNotesStore } from '@/store';
import { createLocalStorageAdapter } from '@/services';
import { DOCUMENT_VERSION, type NotickDocument } from '@/types';

/** Seed data used until Stage 1 defines the real onboarding flow. */
function seedDocument(): NotickDocument {
  return { version: DOCUMENT_VERSION, notes: {}, folders: {} };
}

export function App() {
  const hydrate = useNotesStore((s) => s.hydrate);

  onMount(async () => {
    const stored = await createLocalStorageAdapter().load();
    hydrate(stored?.notes ?? {}, stored?.folders ?? {});
    if (!stored) {
      // First run: start from an empty document (seed hook for demos).
      const { notes, folders } = seedDocument();
      hydrate(notes, folders);
    }
  });

  return (
    <div class="flex h-screen w-full overflow-hidden bg-base-100 text-base-content">
      <Sidebar />
      <EditorShell />
    </div>
  );
}
