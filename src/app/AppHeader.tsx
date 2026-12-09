import { lazy, onCleanup, onMount, Show, Suspense } from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { useOpenSettings } from '@/routes/settingsLocation';
import { t } from '@/i18n';
import { useNotesStore, useUiStore } from '@/store';

const SearchDialog = lazy(() =>
  import('@/search').then(({ SearchDialog }) => ({ default: SearchDialog })),
);

export function AppHeader() {
  const openSettings = useOpenSettings();
  const hydrated = useNotesStore((state) => state.hydrated);
  const search = useUiStore((state) => state.search);
  const openSearch = useUiStore((state) => state.openSearch);
  const closeSearch = useUiStore((state) => state.closeSearch);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const closeMobileSidebar = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setSidebarOpen(false);
  };

  function shortcut(event: KeyboardEvent) {
    if (event.isComposing || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') closeMobileSidebar();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (hydrated()) openSearch();
    }
  }

  onMount(() => window.addEventListener('keydown', shortcut));
  onCleanup(() => window.removeEventListener('keydown', shortcut));

  return (
    <header class="flex min-h-14 shrink-0 items-center gap-1 bg-[var(--notick-shell)] px-2 sm:gap-3 sm:px-4">
      <button
        type="button"
        class="btn btn-ghost btn-sm btn-square notick-touch-square"
        aria-label={t(sidebarOpen() ? 'Collapse sidebar' : 'Expand sidebar')}
        aria-expanded={sidebarOpen()}
        aria-controls={sidebarOpen() ? 'workspace-sidebar' : undefined}
        data-sidebar-toggle
        onClick={toggleSidebar}
      >
        <Icon name="panel-left" size={19} />
      </button>
      <Link to="/" class="px-1 text-lg font-semibold" onClick={closeMobileSidebar}>
        notick
      </Link>
      <div class="ml-auto flex min-w-0 items-center gap-1 sm:gap-2">
        <button
          type="button"
          class="btn btn-ghost btn-sm btn-square notick-touch-square"
          aria-label={t('Search')}
          title={t('Search')}
          aria-keyshortcuts="Control+k Meta+k"
          disabled={!hydrated()}
          onClick={() => openSearch()}
        >
          <Icon name="search" size={18} />
        </button>
        <button
          type="button"
          aria-haspopup="dialog"
          class="btn btn-ghost btn-sm btn-square notick-touch-square"
          aria-label={t('Settings')}
          title={t('Settings')}
          onClick={() => {
            closeMobileSidebar();
            openSettings();
          }}
        >
          <Icon name="settings" size={19} />
        </button>
      </div>
      <Show when={hydrated() && search()} keyed>
        {(request) => (
          <Suspense>
            <SearchDialog initialTag={request.tag} onClose={closeSearch} />
          </Suspense>
        )}
      </Show>
    </header>
  );
}
