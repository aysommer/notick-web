import { t } from '@/i18n';
import { firebaseConfig } from '@/account/firebaseConfig';
import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { RouterProvider } from '@tanstack/solid-router';
import { router } from '@/routes/router';
import {
  useNotesStore,
  flushStorage,
  loadRecentPages,
  loadStoredDocument,
  selectWorkspaceStorage,
} from '@/store';
import { createEmptyDocument, createSeedDocument } from '@/services';

export function App() {
  const hydrate = useNotesStore((s) => s.hydrate);

  const hydrated = useNotesStore((s) => s.hydrated);
  const [loadError, setLoadError] = createSignal(false);

  let cancelled = false;
  let stopAuth: (() => void) | undefined;
  let stopSync: (() => void) | undefined;
  onCleanup(() => {
    cancelled = true;
    stopAuth?.();
    stopSync?.();
  });

  onMount(async () => {
    try {
      const session = firebaseConfig ? await import('@/account/session') : undefined;
      const auth = session?.auth;
      await auth?.authStateReady();
      const uid = auth?.currentUser?.uid;
      const scope = uid && firebaseConfig ? firebaseConfig.projectId + ':' + uid : undefined;
      if (cancelled) return;
      loadRecentPages(scope);
      if (scope) selectWorkspaceStorage(scope);
      if (auth) {
        const { onAuthStateChanged } = await import('firebase/auth');
        if (cancelled) return;
        stopAuth = onAuthStateChanged(auth, (account) => {
          if (cancelled || account?.uid === uid) return;
          cancelled = true;
          stopSync?.();
          useNotesStore.setState({ hydrated: false });
          void flushStorage(true).finally(() => window.location.reload());
        });
      }
      const stored = await loadStoredDocument();
      if (cancelled) return;
      const doc =
        stored ?? (!scope && import.meta.env.DEV ? createSeedDocument() : createEmptyDocument());
      hydrate(doc);
      if (uid && scope) {
        const { startWorkspaceSync } = await import('@/account/workspaceSync');
        if (!cancelled) stopSync = startWorkspaceSync(uid, scope);
      }
    } catch (error) {
      if (cancelled) return;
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
          <Show when={loadError()} fallback={<p role="status">{t('Loading pages…')}</p>}>
            <p role="alert">
              {t(
                'Could not load your pages. Browser storage may be unavailable, or the document may be invalid or from a newer version.',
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
