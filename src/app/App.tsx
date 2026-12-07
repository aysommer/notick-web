import { t } from '@/i18n';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { RouterProvider } from '@tanstack/solid-router';
import { router } from '@/routes/router';
import { useNotesStore, flushStorage, loadStoredDocument } from '@/store';
import { createEmptyDocument, createSeedDocument } from '@/services';

export function App() {
  const hydrate = useNotesStore((s) => s.hydrate);

  const hydrated = useNotesStore((s) => s.hydrated);
  const [loadError, setLoadError] = createSignal(false);

  onMount(async () => {
    try {
      const stored = await loadStoredDocument();
      const doc = stored ?? (import.meta.env.DEV ? createSeedDocument() : createEmptyDocument());
      hydrate(doc.notes, doc.folders);
    } catch (error) {
      console.warn('notick: failed to load document', error);
      setLoadError(true);
    }
  });

  // Persist queued writes before the page goes away; the debounce window
  // would otherwise drop the last edit on a fast reload.
  const flushOnHide = () => void flushStorage(true);
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') flushOnHide();
  };
  window.addEventListener('pagehide', flushOnHide);
  document.addEventListener('visibilitychange', onVisibilityChange);
  onCleanup(() => {
    window.removeEventListener('pagehide', flushOnHide);
    document.removeEventListener('visibilitychange', onVisibilityChange);
  });

  return (
    <Show
      when={hydrated()}
      fallback={
        <main class="p-6">
          <Show when={loadError()} fallback={<p role="status">{t('Loading notes…')}</p>}>
            <p role="alert">
              {t(
                'Could not load your notes. Browser storage may be unavailable, or the document may be invalid or from a newer version.',
              )}
            </p>
            <button type="button" class="btn btn-sm mt-3" onClick={() => window.location.reload()}>
              {t('Reload')}
            </button>
          </Show>
        </main>
      }
    >
      <RouterProvider router={router} />
    </Show>
  );
}
