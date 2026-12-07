import { createSignal, onCleanup, onMount, Show } from 'solid-js';
import { Link } from '@tanstack/solid-router';
import { Icon } from '@/controls/icon';
import { t } from '@/i18n';
import { SearchDialog } from '@/search';
import { useUiStore } from '@/store';

export function AppHeader() {
  const [searchOpen, setSearchOpen] = createSignal(false);
  const sidebarOpen = useUiStore((state) => state.sidebarOpen);
  const toggleSidebar = useUiStore((state) => state.toggleSidebar);
  const setSidebarOpen = useUiStore((state) => state.setSidebarOpen);
  const closeMobileSidebar = () => {
    if (window.matchMedia('(max-width: 639px)').matches) setSidebarOpen(false);
  };

  function showSearch() {
    closeMobileSidebar();
    setSearchOpen(true);
  }

  function shortcut(event: KeyboardEvent) {
    if (event.isComposing || document.querySelector('dialog[open]')) return;
    if (event.key === 'Escape') closeMobileSidebar();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      showSearch();
    }
  }

  onMount(() => window.addEventListener('keydown', shortcut));
  onCleanup(() => window.removeEventListener('keydown', shortcut));

  return (
    <header class="flex min-h-14 shrink-0 items-center gap-1 border-b border-base-300 bg-base-100 px-2 sm:gap-3 sm:px-4">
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
          class="btn btn-ghost btn-sm gap-2 sm:min-w-48 sm:justify-start sm:border-base-300"
          aria-label={t('Search')}
          onClick={showSearch}
        >
          <Icon name="search" size={18} />
          <span>{t('Search')}</span>
          <kbd
            aria-hidden="true"
            class="ml-auto hidden rounded border border-base-300 px-1 text-xs text-base-content/70 sm:inline"
          >
            Ctrl+K
          </kbd>
        </button>
        <Link
          to="/settings"
          class="btn btn-ghost btn-sm btn-square notick-touch-square"
          aria-label={t('Settings')}
          title={t('Settings')}
          onClick={closeMobileSidebar}
        >
          <Icon name="settings" size={19} />
        </Link>
      </div>
      <Show when={searchOpen()}>
        <SearchDialog onClose={() => setSearchOpen(false)} />
      </Show>
    </header>
  );
}
