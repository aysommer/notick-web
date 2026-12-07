import { create } from 'solid-zustand';

/**
 * UI-only state: sidebar collapse, search query, active route focus.
 * Never persisted — this is ephemeral state.
 */
interface UiState {
  sidebarOpen: boolean;
  searchQuery: string;
  toggleSidebar: () => void;
  setSearchQuery: (query: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: typeof window === 'undefined' || !window.matchMedia('(max-width: 639px)').matches,
  searchQuery: '',
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
}));
