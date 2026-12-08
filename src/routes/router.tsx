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
  type ErrorComponentProps,
} from '@tanstack/solid-router';

import { AppHeader } from '@/app';
import { t } from '@/i18n';
import { Home } from '@/views/home';
import { Sidebar } from '@/sidebar';
import { downloadBackup } from '@/services';
import { clearRecovery, flushStorage, useNotesStore, useUiStore } from '@/store';

function AppShell() {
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
      <WorkspaceItemContext />
      <ContextMenuHost />
      <div class="relative flex min-h-0 flex-1 overflow-hidden">
        <Sidebar />
        <main
          class="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-base-100"
          inert={compact() && sidebarOpen()}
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
        </main>
      </div>
    </div>
  );
}

/** Placeholder shown while a lazy route chunk loads. */
function RouteSkeleton() {
  return (
    <div class="flex h-full flex-col gap-3 p-6" aria-busy="true">
      <div class="skeleton h-6 w-48" />
      <div class="skeleton h-4 w-full max-w-xl" />
      <div class="skeleton h-4 w-full max-w-md" />
      <div class="skeleton h-4 w-2/3 max-w-sm" />
    </div>
  );
}

function withSuspense(component: () => JSX.Element, fallback?: JSX.Element) {
  return <Suspense fallback={fallback}>{component()}</Suspense>;
}

const FolderView = lazy(() => import('@/views/folder'));
const NoteView = lazy(() => import('@/editor'));
const Settings = lazy(() => import('@/views/settings'));
const Trash = lazy(() => import('@/views/trash'));

const rootRoute = createRootRoute({ component: AppShell });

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
  component: () => withSuspense(Settings),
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
