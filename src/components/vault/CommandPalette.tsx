import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  FileText,
  Flame,
  Maximize2,
  Minimize2,
  Moon,
  PenLine,
  Plus,
  Search,
  Settings,
  Sun,
} from 'lucide-react';
import { db } from '@/db';
import { createDocument, updateAppSettings } from '@/db/repositories';
import { DOC_TYPE_OPTIONS, getDocTypeLabel } from '@/lib/docMeta';
import { resolveThemeMode, useUIStore } from '@/store/uiStore';

interface PaletteItem {
  id: string;
  group: 'Tulisan' | 'Buat Baru' | 'Navigasi' | 'Aksi Cepat';
  label: string;
  subtitle?: string;
  icon: typeof FileText;
  keywords?: string;
  action: () => void | Promise<void>;
}

export function CommandPalette() {
  const activeModal = useUIStore((s) => s.activeModal);
  const closeModal = useUIStore((s) => s.closeModal);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);
  const activeDocumentId = useUIStore((s) => s.activeDocumentId);
  const focusMode = useUIStore((s) => s.focusMode);
  const setFocusMode = useUIStore((s) => s.setFocusMode);
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const showToast = useUIStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const isOpen = activeModal === 'command_palette';

  const documents = useLiveQuery(
    async () => {
      if (!isOpen) return [];
      const rows = await db.documents.orderBy('updatedAt').reverse().toArray();
      return rows.filter((d) => !d.archived);
    },
    [isOpen]
  );

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const items = useMemo<PaletteItem[]>(() => {
    const docItems: PaletteItem[] = (documents ?? []).map((doc) => ({
      id: `doc-${doc.id}`,
      group: 'Tulisan',
      label: doc.title || 'Tanpa Judul',
      subtitle: `${getDocTypeLabel(doc.type)} · ${doc.wordCount} kata`,
      icon: FileText,
      keywords: [doc.title, doc.subtitle, doc.contentText, doc.tags.join(' ')].join(' '),
      action: () => {
        setActiveDocumentId(doc.id);
        setActiveTab('write');
      },
    }));

    const createItems: PaletteItem[] = DOC_TYPE_OPTIONS.map((opt) => ({
      id: `new-${opt.value}`,
      group: 'Buat Baru',
      label: `Buat ${opt.label} Baru`,
      subtitle: opt.hint,
      icon: Plus,
      keywords: `baru buat tambah new draft ${opt.label} ${opt.value}`,
      action: async () => {
        const created = await createDocument({ type: opt.value });
        setActiveDocumentId(created.id);
        setActiveTab('write');
      },
    }));

    const navItems: PaletteItem[] = [
      {
        id: 'nav-write',
        group: 'Navigasi',
        label: 'Buka tab Tulis (Vault & Studio)',
        icon: PenLine,
        keywords: 'tulis vault draf studio write',
        action: () => {
          setActiveDocumentId(null);
          setActiveTab('write');
        },
      },
      {
        id: 'nav-reading',
        group: 'Navigasi',
        label: 'Buka tab Bacaan',
        icon: BookOpen,
        keywords: 'bacaan buku kutipan reading',
        action: () => setActiveTab('reading'),
      },
      {
        id: 'nav-rhythm',
        group: 'Navigasi',
        label: 'Buka tab Ritme (Dashboard)',
        icon: Flame,
        keywords: 'ritme dashboard target gauge konsistensi',
        action: () => setActiveTab('rhythm'),
      },
      {
        id: 'nav-settings',
        group: 'Navigasi',
        label: 'Buka tab Pengaturan',
        icon: Settings,
        keywords: 'pengaturan setelan backup export import tema',
        action: () => setActiveTab('settings'),
      },
    ];

    const resolvedTheme = resolveThemeMode(theme);
    const nextTheme = resolvedTheme === 'sumi' ? 'warm' : 'sumi';
    const actionItems: PaletteItem[] = [
      {
        id: 'action-focus',
        group: 'Aksi Cepat',
        label: focusMode ? 'Keluar Focus / Zen Mode' : 'Masuk Focus / Zen Mode',
        subtitle: 'Ctrl+Shift+F',
        icon: focusMode ? Minimize2 : Maximize2,
        keywords: 'focus zen mode distraksi layar penuh',
        action: async () => {
          if (focusMode) {
            setFocusMode(false);
            return;
          }
          if (!activeDocumentId && documents && documents.length > 0) {
            setActiveDocumentId(documents[0].id);
          } else if (!activeDocumentId) {
            const created = await createDocument({ type: 'essay' });
            setActiveDocumentId(created.id);
          }
          setActiveTab('write');
          setFocusMode(true);
        },
      },
      {
        id: 'action-theme',
        group: 'Aksi Cepat',
        label: `Ganti tema ke ${nextTheme === 'sumi' ? 'Sumi Night' : 'Washi (Warm Paper)'}`,
        icon: nextTheme === 'sumi' ? Moon : Sun,
        keywords: 'tema theme dark light washi sumi gelap terang',
        action: () => {
          setTheme(nextTheme);
          void updateAppSettings({ theme: nextTheme });
          showToast(
            `Tema diganti ke ${nextTheme === 'sumi' ? 'Sumi Night' : 'Washi (Warm Paper)'}.`
          );
        },
      },
    ];

    const normalized = query.trim().toLowerCase();
    const combined = normalized
      ? [...docItems, ...actionItems, ...createItems, ...navItems].filter((item) =>
          [item.label, item.subtitle ?? '', item.keywords ?? '']
            .join(' ')
            .toLowerCase()
            .includes(normalized)
        )
      : [...docItems.slice(0, 5), ...createItems.slice(0, 4), ...actionItems, ...navItems];

    return combined;
  }, [
    documents,
    query,
    theme,
    focusMode,
    activeDocumentId,
    setActiveDocumentId,
    setActiveTab,
    setFocusMode,
    setTheme,
    showToast,
  ]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!isOpen) return null;

  const executeItem = async (item: PaletteItem | undefined) => {
    if (!item) return;
    closeModal();
    await item.action();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (items.length === 0 ? 0 : (idx + 1) % items.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) =>
        items.length === 0 ? 0 : (idx - 1 + items.length) % items.length
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void executeItem(items[selectedIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
    }
  };

  // Group items preserving order
  const groups: { name: PaletteItem['group']; entries: { item: PaletteItem; index: number }[] }[] = [];
  items.forEach((item, index) => {
    let group = groups.find((g) => g.name === item.group);
    if (!group) {
      group = { name: item.group, entries: [] };
      groups.push(group);
    }
    group.entries.push({ item, index });
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12dvh] px-4 bg-black/40 backdrop-blur-[2px]"
      onClick={closeModal}
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        className="w-full max-w-[540px] rounded-3xl bg-surface border border-border-subtle overflow-hidden"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 h-14 border-b border-border-subtle">
          <Search className="w-4 h-4 text-ink-tertiary shrink-0" strokeWidth={1.7} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari tulisan, tag, atau perintah…"
            className="flex-1 bg-transparent text-sm text-ink placeholder:text-ink-tertiary focus:outline-none"
          />
          <span className="font-mono-meta text-[10px] px-1.5 py-0.5 rounded border border-border-subtle text-ink-tertiary shrink-0">
            Esc
          </span>
        </div>

        {/* Results */}
        <div className="max-h-[55dvh] overflow-y-auto p-2 space-y-2">
          {groups.length > 0 ? (
            groups.map((group) => (
              <div key={group.name} className="space-y-0.5">
                <div className="px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-ink-tertiary">
                  {group.name}
                </div>
                {group.entries.map(({ item, index }) => {
                  const Icon = item.icon;
                  const active = index === selectedIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => void executeItem(item)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                        active ? 'bg-accent-soft text-accent-text' : 'text-ink hover:bg-surface-muted'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-accent-text' : 'text-ink-secondary'
                        }`}
                        strokeWidth={1.6}
                      />
                      <span className="text-sm font-medium truncate flex-1">{item.label}</span>
                      {item.subtitle && (
                        <span
                          className={`text-[11px] shrink-0 font-mono-meta hidden sm:inline ${
                            active ? 'text-accent-text/80' : 'text-ink-tertiary'
                          }`}
                        >
                          {item.subtitle}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          ) : (
            <div className="py-10 text-center text-xs text-ink-tertiary">
              Tidak ditemukan hasil untuk “{query}”.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
