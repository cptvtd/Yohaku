import { useLiveQuery } from 'dexie-react-hooks';
import {
  FileText,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Search,
  Sun,
} from 'lucide-react';
import { db } from '@/db';
import { updateAppSettings } from '@/db/repositories';
import { getDocTypeLabel } from '@/lib/docMeta';
import { useUIStore } from '@/store/uiStore';
import type { ThemeMode } from '@/types';
import { NAV_ITEMS } from './navItems';

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'warm', label: 'Warm Paper', icon: Sun },
  { value: 'sumi', label: 'Sumi Night', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor },
];

export function DesktopSidebar() {
  const activeTab = useUIStore((s) => s.activeTab);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const sidebarCollapsed = useUIStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const focusMode = useUIStore((s) => s.focusMode);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const activeDocumentId = useUIStore((s) => s.activeDocumentId);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);

  const recentDocs = useLiveQuery(async () => {
    const rows = await db.documents
      .orderBy('updatedAt')
      .reverse()
      .filter((doc) => !doc.archived)
      .toArray();
    return rows
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      })
      .slice(0, 6);
  }, []);

  if (focusMode && activeTab === 'write') return null;

  const cycleTheme = () => {
    const idx = THEME_OPTIONS.findIndex((o) => o.value === theme);
    const next = THEME_OPTIONS[(idx + 1) % THEME_OPTIONS.length].value;
    setTheme(next);
    void updateAppSettings({ theme: next });
  };

  const currentThemeMeta = THEME_OPTIONS.find((o) => o.value === theme) ?? THEME_OPTIONS[2];
  const ThemeIcon = currentThemeMeta.icon;

  return (
    <aside
      aria-label="Navigasi desktop"
      className={`hidden md:flex flex-col shrink-0 sticky top-0 h-[100dvh] border-r border-border-subtle bg-surface/80 backdrop-blur-md transition-[width] duration-200 ease-out select-none ${
        sidebarCollapsed ? 'w-[72px]' : 'w-[260px]'
      }`}
    >
      {/* Header / Brand */}
      <div
        className={`flex items-center h-16 px-4 ${
          sidebarCollapsed ? 'justify-center' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={() => setActiveTab('write')}
          className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none"
          title="Yohaku (余白)"
        >
          <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-nav-dark text-on-dark shrink-0 shadow-sm">
            <span className="font-prose text-base leading-none tracking-tight">余</span>
          </span>
          {!sidebarCollapsed && (
            <div className="min-w-0 leading-tight">
              <div className="font-prose text-lg font-medium tracking-tight text-ink">
                Yohaku
              </div>
              <div className="font-mono-meta text-[10px] tracking-widest uppercase text-ink-tertiary">
                余白 · Local-First
              </div>
            </div>
          )}
        </button>

        {!sidebarCollapsed && (
          <button
            type="button"
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            title="Sembunyikan sidebar (Ctrl+\)"
            aria-label="Sembunyikan sidebar"
          >
            <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.5} />
          </button>
        )}
      </div>

      {/* Quick Action CTA + Command Palette trigger */}
      <div className={`px-3 pt-1 pb-4 space-y-2 ${sidebarCollapsed ? 'flex flex-col items-center' : ''}`}>
        <button
          type="button"
          onClick={() => setActiveModal('quick_action')}
          className={`flex items-center justify-center gap-2 rounded-full bg-accent text-[#1C1B18] font-medium text-sm hover:bg-accent-hover active:scale-[0.98] transition-all cursor-pointer ${
            sidebarCollapsed ? 'w-11 h-11 p-0' : 'w-full h-11 px-4'
          }`}
          style={{ boxShadow: 'var(--shadow-accent)' }}
          title="Aksi cepat"
          aria-label="Aksi cepat"
        >
          <Plus className="w-[18px] h-[18px]" strokeWidth={2} />
          {!sidebarCollapsed && <span>Tulisan Baru</span>}
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('command_palette')}
          title="Cari & perintah cepat (Ctrl+K)"
          aria-label="Buka Command Palette"
          className={`flex items-center rounded-xl border border-border-subtle bg-canvas/60 text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer ${
            sidebarCollapsed
              ? 'w-10 h-9 justify-center'
              : 'w-full h-9 px-3 justify-between text-xs'
          }`}
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.6} />
            {!sidebarCollapsed && <span className="truncate">Cari…</span>}
          </span>
          {!sidebarCollapsed && (
            <span className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded bg-surface border border-border-subtle text-ink-tertiary shrink-0">
              Ctrl+K
            </span>
          )}
        </button>
      </div>

      {/* Primary Nav */}
      <nav className="px-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              title={sidebarCollapsed ? item.label : undefined}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 rounded-xl text-sm transition-colors cursor-pointer ${
                sidebarCollapsed ? 'justify-center h-11 px-0' : 'h-10 px-3'
              } ${
                isActive
                  ? 'bg-accent-soft text-accent-text font-medium'
                  : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.5} />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Recent Drafts (expanded only) */}
      {!sidebarCollapsed && (
        <div className="flex-1 min-h-0 flex flex-col mt-6 px-3 overflow-hidden">
          <div className="px-3 mb-2 text-[11px] font-medium uppercase tracking-wider text-ink-tertiary">
            Draf Terbaru
          </div>
          <div className="flex-1 overflow-y-auto space-y-0.5 pr-1">
            {recentDocs && recentDocs.length > 0 ? (
              recentDocs.map((doc) => {
                const isDocActive = activeTab === 'write' && activeDocumentId === doc.id;
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      setActiveDocumentId(doc.id);
                      setActiveTab('write');
                    }}
                    className={`w-full flex items-start gap-2.5 px-3 py-2 rounded-xl text-left transition-colors group cursor-pointer ${
                      isDocActive
                        ? 'bg-accent-soft/80 text-accent-text'
                        : 'hover:bg-surface-muted'
                    }`}
                  >
                    {doc.pinned ? (
                      <Pin
                        className="w-3.5 h-3.5 mt-0.5 shrink-0 text-accent"
                        strokeWidth={1.9}
                      />
                    ) : (
                      <FileText
                        className={`w-4 h-4 mt-0.5 shrink-0 ${
                          isDocActive
                            ? 'text-accent-text'
                            : 'text-ink-tertiary group-hover:text-ink-secondary'
                        }`}
                        strokeWidth={1.5}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[13px] font-medium truncate ${
                          isDocActive ? 'text-accent-text' : 'text-ink'
                        }`}
                      >
                        {doc.title || 'Tanpa Judul'}
                      </div>
                      <div className="font-mono-meta text-[10px] text-ink-tertiary truncate">
                        {getDocTypeLabel(doc.type)} · {doc.wordCount} kata
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-2 text-xs text-ink-tertiary">
                Belum ada draf tersimpan.
              </div>
            )}
          </div>
        </div>
      )}

      {sidebarCollapsed && <div className="flex-1" />}

      {/* Footer Controls */}
      <div
        className={`p-3 border-t border-border-subtle flex items-center gap-1.5 ${
          sidebarCollapsed ? 'flex-col' : 'justify-between'
        }`}
      >
        <button
          type="button"
          onClick={cycleTheme}
          title={`Tema: ${currentThemeMeta.label} (klik untuk ganti)`}
          className={`flex items-center gap-2 rounded-xl text-xs text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer ${
            sidebarCollapsed ? 'w-10 h-10 justify-center' : 'px-2.5 py-2 flex-1 min-w-0'
          }`}
        >
          <ThemeIcon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
          {!sidebarCollapsed && <span className="truncate">{currentThemeMeta.label}</span>}
        </button>

        {sidebarCollapsed ? (
          <button
            type="button"
            onClick={toggleSidebar}
            title="Perluas sidebar (Ctrl+\)"
            aria-label="Perluas sidebar"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.5} />
          </button>
        ) : (
          <span
            className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded border border-border-subtle text-ink-tertiary shrink-0"
            title="Pintasan collapse sidebar"
          >
            Ctrl+\
          </span>
        )}
      </div>
    </aside>
  );
}
