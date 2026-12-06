import { lazy, Show, Suspense, type JSX } from 'solid-js';
import { createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/solid-router';

import { Sidebar } from '@/sidebar';
import { flushStorage, useNotesStore } from '@/store';

function AppShell() {
  const saveError = useNotesStore((s) => s.saveError);

  return (
    <div class="flex h-screen w-full overflow-hidden bg-base-100 text-base-content">
      <Sidebar />
      <main class="relative flex h-full min-w-0 flex-1 flex-col bg-base-100">
        <Show when={saveError()}>
          {(message) => (
            <div class="alert alert-warning shrink-0">
              <p role="alert">{message()}</p>
              <button type="button" class="btn btn-sm" onClick={() => void flushStorage()}>
                Retry save
              </button>
            </div>
          )}
        </Show>
        <Outlet />
      </main>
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

/** Wraps a lazy route component in Suspense with a daisyUI skeleton. */
function withSuspense(component: () => JSX.Element) {
  return <Suspense fallback={<RouteSkeleton />}>{component()}</Suspense>;
}

const Home = lazy(() => import('@/views/home'));
const FolderView = lazy(() => import('@/views/folder'));
const NoteView = lazy(() => import('@/editor'));

const rootRoute = createRootRoute({ component: AppShell });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: () => withSuspense(Home),
});

const noteRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/note/$noteId',
  component: () => withSuspense(NoteView),
});

const folderRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/folder/$folderId',
  component: () => withSuspense(FolderView),
});

const routeTree = rootRoute.addChildren([indexRoute, noteRoute, folderRoute]);

export const router = createRouter({ routeTree, basepath: '/' });

declare module '@tanstack/solid-router' {
  interface Register {
    router: typeof router;
  }
}
