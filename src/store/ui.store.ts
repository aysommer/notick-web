import { create } from 'solid-zustand';

/**
 * UI-only state: sidebar collapse.
 * Never persisted — this is ephemeral state.
 */
interface UiState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
}

export const useUiStore = create<UiState>((set) => ({
  sidebarOpen: typeof window === 'undefined' || !window.matchMedia('(max-width: 639px)').matches,
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
}));
