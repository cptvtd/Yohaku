import { create } from 'zustand';
import type { NavTab, ThemeMode } from '@/types';

export type ResolvedTheme = 'warm' | 'sumi';
export type ActiveModal = 'none' | 'quick_action' | 'command_palette';

const THEME_STORAGE_KEY = 'yohaku-ui-theme';

function readInitialTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'warm' || stored === 'sumi' || stored === 'system') {
      return stored;
    }
  } catch {
    // Abaikan bila localStorage tidak tersedia
  }
  return 'system';
}

export function resolveThemeMode(theme: ThemeMode): ResolvedTheme {
  if (theme === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'sumi' : 'warm';
    }
    return 'warm';
  }
  return theme;
}

export function applyThemeToDocument(theme: ThemeMode): ResolvedTheme {
  const resolved = resolveThemeMode(theme);
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', resolved);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', resolved === 'sumi' ? '#121211' : '#F5F1EA');
    }
  }
  return resolved;
}

interface UIState {
  activeTab: NavTab;
  sidebarCollapsed: boolean;
  theme: ThemeMode;
  focusMode: boolean;
  activeModal: ActiveModal;
  activeDocumentId: string | null;
  toastMessage: string | null;

  setActiveTab: (tab: NavTab) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setTheme: (theme: ThemeMode) => void;
  setFocusMode: (enabled: boolean) => void;
  toggleFocusMode: () => void;
  setActiveModal: (modal: ActiveModal) => void;
  closeModal: () => void;
  setActiveDocumentId: (id: string | null) => void;
  showToast: (message: string) => void;
  clearToast: () => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useUIStore = create<UIState>((set) => ({
  activeTab: 'write',
  sidebarCollapsed: false,
  theme: readInitialTheme(),
  focusMode: false,
  activeModal: 'none',
  activeDocumentId: null,
  toastMessage: null,

  setActiveTab: (activeTab) =>
    set((state) => ({
      activeTab,
      focusMode: activeTab === 'write' ? state.focusMode : false,
    })),
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),

  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Abaikan bila localStorage penuh / terkunci
    }
    applyThemeToDocument(theme);
    set({ theme });
  },

  setFocusMode: (focusMode) => set({ focusMode }),
  toggleFocusMode: () => set((state) => ({ focusMode: !state.focusMode })),
  setActiveModal: (activeModal) => set({ activeModal }),
  closeModal: () => set({ activeModal: 'none' }),
  setActiveDocumentId: (activeDocumentId) => set({ activeDocumentId }),

  showToast: (toastMessage) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toastMessage });
    toastTimer = setTimeout(() => {
      set({ toastMessage: null });
      toastTimer = null;
    }, 2600);
  },

  clearToast: () => {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    set({ toastMessage: null });
  },
}));
