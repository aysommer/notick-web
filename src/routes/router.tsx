import { ContextMenuHost } from '@/controls/context-menu';
import { WorkspaceItemContext } from '@/workspace';
import {
  createEffect,
  createSignal,
  on,
  lazy,
  onCleanup,
  onMount,
  Show,
  Suspense,
  type JSX,
} from 'solid-js';
import {
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  Outlet,
  useParams,
  useLocation,
  useSearch,
  useNavigate,
  type ErrorComponentProps,
} from '@tanstack/solid-router';

import { AppHeader } from '@/app';
import { t } from '@/i18n';
import { Home } from '@/views/home';
import { Sidebar } from '@/sidebar';
import { downloadBackup } from '@/services';
import { clearRecovery, flushStorage, useNotesStore, useUiStore } from '@/store';

function AppShell() {
  const location = useLocation();
  const search = useSearch({ from: '__root__' });
  const navigate = useNavigate();
  const legacySettings = () => /^\/settings\/?$/.test(location().pathname);
  const settings = () =>
    search().settings ??
    (legacySettings() ? (location().hash === 'account' ? 'account' : 'app') : undefined);
  const closeSettings = () => {
    const current = location();
    void navigate({
      to: legacySettings() ? '/' : current.pathname,
      hash: legacySettings() ? '' : current.hash,
      search: {},
      replace: true,
      resetScroll: false,
      hashScrollIntoView: false,
    });
  };
  const hydrated = useNotesStore((s) => s.hydrated);
  const loadError = useNotesStore((s) => s.loadError);
  const saveError = useNotesStore((s) => s.saveError);
  const recovery = useNotesStore((s) => s.recoveryDocument);

  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const [compact, setCompact] = createSignal(window.matchMedia('(max-width: 639px)').matches);

  const params = useParams({ strict: false });
  const notes = useNotesStore((state) => state.notes);
  const folders = useNotesStore((state) => state.folders);
  createEffect(
    on(
      () => {
        if (!hydrated()) return;
        const { noteId, folderId } = params();
        if (noteId && Object.hasOwn(notes(), noteId)) return 'note:' + noteId;
        if (folderId && Object.hasOwn(folders(), folderId)) return 'folder:' + folderId;
      },
      (key) => {
        if (!key) return;
        const kind = key.startsWith('note:') ? 'note' : 'folder';
        useUiStore.getState().recordPageOpen({ kind, id: key.slice(kind.length + 1) });
      },
    ),
  );

  onMount(() => {
    const media = window.matchMedia('(max-width: 639px)');
    const update = (event: MediaQueryListEvent) => setCompact(event.matches);
    media.addEventListener('change', update);
    onCleanup(() => media.removeEventListener('change', update));
  });

  return (
    <div class="flex h-dvh w-full flex-col overflow-hidden bg-[var(--notick-shell)] text-base-content">
      <AppHeader />
      <Show when={hydrated() && settings()} keyed>
        {(section) => (
          <Suspense>
            <Settings section={section} onClose={closeSettings} />
          </Suspense>
        )}
      </Show>
      <Show when={hydrated()}>
        <WorkspaceItemContext />
        <ContextMenuHost />
      </Show>
      <div class="relative flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />
        <main
          class="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-base-100"
          inert={compact() && sidebarOpen()}
          aria-busy={!hydrated() && !loadError()}
        >
          <Show
            when={hydrated()}
            fallback={
              <Show when={loadError()}>
                <section class="p-6">
                  <p role="alert">
                    {t(
                      'Could not load your pages. Browser storage may be unavailable, or the document may be invalid or from a newer version.',
                    )}
                  </p>
                  <button
                    type="button"
                    class="btn btn-sm mt-3"
                    onClick={() => window.location.reload()}
                  >
                    {t('Reload')}
                  </button>
                </section>
              </Show>
            }
          >
            <Show when={saveError()}>
              {(message) => (
                <div class="alert alert-warning shrink-0">
                  <p role="alert">{t(message())}</p>
                  <button type="button" class="btn btn-sm" onClick={() => void flushStorage()}>
                    {t('Retry save')}
                  </button>
                </div>
              )}
            </Show>
            <Show when={recovery()}>
              {(doc) => (
                <div class="alert alert-warning shrink-0">
                  <p role="alert">
                    {t('This tab has unsaved edits from an older workspace revision.')}
                  </p>
                  <button
                    type="button"
                    class="btn btn-sm"
                    onClick={() => {
                      downloadBackup(doc());
                      clearRecovery();
                    }}
                  >
                    {t('Download recovery JSON')}
                  </button>
                </div>
              )}
            </Show>
            <Outlet />
          </Show>
        </main>
      </div>
    </div>
  );
}

/** Show a placeholder only if the editor module takes time to load. */
function RouteSkeleton() {
  const [visible, setVisible] = createSignal(false);

  onMount(() => {
    const timer = window.setTimeout(() => setVisible(true), 180);
    onCleanup(() => window.clearTimeout(timer));
  });

  return (
    <Show when={visible()}>
      <div class="flex flex-1 flex-col" aria-busy="true">
        <div class="min-h-11 shrink-0" />
        <div class="notick-editor mx-auto flex w-full max-w-3xl flex-col gap-3 py-5 pe-3 sm:py-10 sm:pe-6">
          <div class="skeleton h-8 w-40 max-w-full sm:h-10 sm:w-48" />
          <div class="skeleton mt-8 h-4 w-4/5" />
          <div class="skeleton h-4 w-3/5" />
        </div>
      </div>
    </Show>
  );
}

function withSuspense(component: () => JSX.Element, fallback?: JSX.Element) {
  return <Suspense fallback={fallback}>{component()}</Suspense>;
}

const FolderView = lazy(() => import('@/views/folder'));
const NoteView = lazy(() => import('@/editor'));
const Settings = lazy(() => import('@/views/settings'));
const Trash = lazy(() => import('@/views/trash'));

const rootRoute = createRootRoute({
  component: AppShell,
  validateSearch: (search: Record<string, unknown>): { settings?: 'app' | 'account' } => {
    const settings = search.settings;
    return settings === 'app' || settings === 'account' ? { settings } : {};
  },
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: Home,
});

const noteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/note/$noteId',
  component: () => withSuspense(NoteView, <RouteSkeleton />),
});

const folderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/folder/$folderId',
  component: () => withSuspense(FolderView),
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: Home,
});

const trashRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/trash',
  component: () => withSuspense(Trash),
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  noteRoute,
  folderRoute,
  settingsRoute,
  trashRoute,
]);

function RouteError(props: ErrorComponentProps) {
  return (
    <section class="space-y-3 p-6">
      <p role="alert">{t('Could not open this page.')}</p>
      <button type="button" class="btn btn-sm" onClick={() => props.reset()}>
        {t('Try again')}
      </button>
      <a href="/" class="btn btn-ghost btn-sm">
        {t('Workspace home')}
      </a>
    </section>
  );
}

function RouteNotFound() {
  return (
    <section class="space-y-3 p-6">
      <p>{t('Page not found.')}</p>
      <Link to="/" class="btn btn-ghost btn-sm">
        {t('Workspace home')}
      </Link>
    </section>
  );
}

export const router = createRouter({
  routeTree,
  basepath: '/',
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
});

declare module '@tanstack/solid-router' {
  interface Register {
    router: typeof router;
  }
}
