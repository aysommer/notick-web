import { create } from 'solid-zustand';
import type { WorkspaceTarget } from '@/types';

let recentKey = 'notick:recent:guest';
const RECENT_LIMIT = 20;

interface UiState {
  accountActive: boolean;
  sidebarOpen: boolean;
  search: { tag?: string } | null;
  openSearch: (tag?: string) => void;
  closeSearch: () => void;
  recent: WorkspaceTarget[];
  recordPageOpen: (target: WorkspaceTarget) => void;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  accountActive: false,
  sidebarOpen: typeof window === 'undefined' || !window.matchMedia('(max-width: 639px)').matches,
  search: null,
  openSearch: (tag) =>
    set((state) => ({
      search: { tag },
      sidebarOpen: !window.matchMedia('(max-width: 639px)').matches && state.sidebarOpen,
    })),
  closeSearch: () => set({ search: null }),
  recent: [],
  recordPageOpen: (target) =>
    set((state) => {
      const recent = [
        target,
        ...state.recent.filter((page) => page.kind !== target.kind || page.id !== target.id),
      ].slice(0, RECENT_LIMIT);
      try {
        localStorage.setItem(recentKey, JSON.stringify(recent));
      } catch {
        // The list remains available in this tab.
      }
      return { recent };
    }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
}));

export function loadRecentPages(scope?: string) {
  recentKey = 'notick:recent:' + (scope ?? 'guest');
  let recent: WorkspaceTarget[] = [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(recentKey) ?? '[]');
    if (Array.isArray(raw)) {
      recent = raw
        .filter(
          (page): page is WorkspaceTarget =>
            page !== null &&
            typeof page === 'object' &&
            (page.kind === 'note' || page.kind === 'folder') &&
            typeof page.id === 'string',
        )
        .slice(0, RECENT_LIMIT);
    }
  } catch {
    // An unavailable or invalid list starts empty.
  }
  useUiStore.setState({ recent });
}
