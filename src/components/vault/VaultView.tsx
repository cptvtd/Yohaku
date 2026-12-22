import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileText, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { db } from '@/db';
import {
  createDocument,
  deleteDocumentAndSnapshots,
  togglePinDocument,
} from '@/db/repositories';
import {
  DOC_STATUS_OPTIONS,
  DOC_TYPE_OPTIONS,
  formatRelativeTime,
  getDocStatusLabel,
  getDocTypeLabel,
} from '@/lib/docMeta';
import { useUIStore } from '@/store/uiStore';
import type { DocStatus, DocType, WritingDocument } from '@/types';
import { WritingEditor } from '@/components/editor/WritingEditor';
import { DeleteConfirmModal } from './DeleteConfirmModal';

type FilterChip = 'all' | DocType | 'published';

const FILTER_CHIPS: { value: FilterChip; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'essay', label: 'Esai' },
  { value: 'poem', label: 'Puisi' },
  { value: 'prose_poem', label: 'Prosa Puisi' },
  { value: 'lyrics', label: 'Lirik' },
  { value: 'published', label: 'Terbit' },
];

export function VaultView() {
  const activeDocumentId = useUIStore((s) => s.activeDocumentId);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);
  const showToast = useUIStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [chip, setChip] = useState<FilterChip>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DocStatus>('all');
  const [deleteTarget, setDeleteTarget] = useState<WritingDocument | null>(null);

  const documents = useLiveQuery(
    async () => {
      const rows = await db.documents.orderBy('updatedAt').reverse().toArray();
      return rows.filter((d) => !d.archived);
    },
    []
  );

  const activeDocument = useMemo(
    () => documents?.find((d) => d.id === activeDocumentId) ?? null,
    [documents, activeDocumentId]
  );

  const filteredDocs = useMemo(() => {
    if (!documents) return [];
    const normalizedQuery = query.trim().toLowerCase();

    return documents
      .filter((doc) => {
        if (chip === 'published' && doc.status !== 'published') return false;
        if (chip !== 'all' && chip !== 'published' && doc.type !== chip) return false;
        if (statusFilter !== 'all' && doc.status !== statusFilter) return false;

        if (!normalizedQuery) return true;
        const haystack = [
          doc.title,
          doc.subtitle,
          doc.contentText,
          doc.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(normalizedQuery);
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [documents, query, chip, statusFilter]);

  const handleCreateDraft = async (presetType?: DocType) => {
    const inferredType: DocType =
      presetType ??
      (chip !== 'all' && chip !== 'published' ? chip : 'essay');
    const created = await createDocument({ type: inferredType });
    setActiveDocumentId(created.id);
  };

  const handleTogglePin = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const isNowPinned = await togglePinDocument(id);
    showToast(isNowPinned ? 'Draf disematkan di atas.' : 'Semat dilepas.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const idToDelete = deleteTarget.id;
    setDeleteTarget(null);
    await deleteDocumentAndSnapshots(idToDelete);
    if (activeDocumentId === idToDelete) {
      setActiveDocumentId(null);
    }
    showToast('Draf dihapus permanen.');
  };

  // Saat dokumen aktif dipilih, render WritingEditor penuh
  if (activeDocument) {
    return (
      <WritingEditor
        key={activeDocument.id}
        document={activeDocument}
        onBackToVault={() => setActiveDocumentId(null)}
      />
    );
  }

  return (
    <section className="space-y-5">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-prose text-3xl md:text-4xl font-medium tracking-tight text-ink">
            Tulisan
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            {documents?.length ?? 0} draf tersimpan lokal di perangkat ini.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleCreateDraft()}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-accent text-[#1C1B18] text-sm font-medium hover:bg-accent-hover active:scale-[0.98] transition-all cursor-pointer shrink-0"
          style={{ boxShadow: 'var(--shadow-accent)' }}
        >
          <Plus className="w-4 h-4" strokeWidth={2.1} />
          <span>Baru</span>
        </button>
      </header>

      {/* Search Bar */}
      <div className="relative">
        <Search
          className="w-4 h-4 text-ink-tertiary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          strokeWidth={1.6}
        />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari judul, isi tulisan, atau tag…"
          className="w-full h-11 pl-11 pr-10 rounded-full bg-surface border border-border-subtle text-sm text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent transition-colors"
          style={{ boxShadow: 'var(--shadow-card)' }}
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian"
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-tertiary hover:text-ink absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        )}
      </div>

      {/* Category Chips + Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1 max-w-full">
          {FILTER_CHIPS.map((item) => {
            const active = chip === item.value;
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => setChip(item.value)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-nav-dark text-on-dark'
                    : 'bg-surface border border-border-subtle text-ink-secondary hover:text-ink hover:bg-surface-muted'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <select
          aria-label="Filter status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | DocStatus)}
          className="h-8 px-3 rounded-full bg-surface border border-border-subtle text-xs text-ink-secondary focus:outline-none focus:border-accent cursor-pointer shrink-0"
        >
          <option value="all">Semua status</option>
          {DOC_STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Draft Cards List */}
      {filteredDocs.length > 0 ? (
        <div className="space-y-3">
          {filteredDocs.map((doc) => {
            const snippet = (doc.subtitle || doc.contentText || '').trim();
            return (
              <article
                key={doc.id}
                onClick={() => setActiveDocumentId(doc.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveDocumentId(doc.id);
                  }
                }}
                className="group rounded-2xl bg-surface border border-border-subtle hover:border-border-strong p-4 sm:p-5 transition-all cursor-pointer"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {doc.pinned && (
                        <Pin
                          className="w-3.5 h-3.5 text-accent shrink-0"
                          strokeWidth={2}
                        />
                      )}
                      <h2 className="font-prose text-xl font-medium text-ink leading-snug truncate">
                        {doc.title || 'Tanpa Judul'}
                      </h2>
                    </div>

                    {snippet ? (
                      <p className="text-[13px] text-ink-secondary line-clamp-2 leading-relaxed">
                        {snippet}
                      </p>
                    ) : (
                      <p className="text-[13px] italic text-ink-tertiary">
                        Belum ada isi tulisan…
                      </p>
                    )}

                    <div className="pt-2 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="px-2.5 py-0.5 rounded-full bg-accent-soft text-accent-text font-medium">
                        {getDocTypeLabel(doc.type)}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-surface-muted text-ink-secondary">
                        {getDocStatusLabel(doc.status)}
                      </span>
                      {doc.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className="text-ink-tertiary">
                          #{tag}
                        </span>
                      ))}
                      <span className="font-mono-meta text-ink-tertiary ml-auto">
                        {doc.wordCount} kata · {formatRelativeTime(doc.updatedAt)}
                      </span>
                    </div>
                  </div>

                  {/* Quick pin & delete controls */}
                  <div className="flex items-center gap-1 shrink-0 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
                    <button
                      type="button"
                      onClick={(e) => void handleTogglePin(e, doc.id)}
                      title={doc.pinned ? 'Lepas semat' : 'Sematkan'}
                      aria-label={doc.pinned ? 'Lepas semat' : 'Sematkan'}
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        doc.pinned
                          ? 'bg-accent-soft text-accent-text'
                          : 'text-ink-tertiary hover:text-ink hover:bg-surface-muted'
                      }`}
                    >
                      <Pin className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setDeleteTarget(doc);
                      }}
                      title="Hapus draf"
                      aria-label="Hapus draf"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-ink-tertiary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-surface border border-dashed border-border-strong p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-surface-muted text-ink-tertiary flex items-center justify-center mx-auto">
            <FileText className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-medium text-ink">
              {query || chip !== 'all' || statusFilter !== 'all'
                ? 'Tidak ada tulisan yang cocok'
                : 'Belum ada tulisan'}
            </h2>
            <p className="text-xs text-ink-secondary">
              {query || chip !== 'all' || statusFilter !== 'all'
                ? 'Coba ubah kata kunci pencarian atau pilih filter lain.'
                : 'Mulai esai, puisi, prosa puisi, atau lirik pertamamu.'}
            </p>
          </div>
          {!query && chip === 'all' && statusFilter === 'all' && (
            <div className="pt-1 flex flex-wrap justify-center gap-2">
              {DOC_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void handleCreateDraft(opt.value)}
                  className="px-3 py-1.5 rounded-full bg-surface-muted hover:bg-accent-soft hover:text-accent-text text-xs font-medium text-ink-secondary transition-colors cursor-pointer"
                >
                  + {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {deleteTarget && (
        <DeleteConfirmModal
          title={deleteTarget.title}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => void handleConfirmDelete()}
        />
      )}
    </section>
  );
}
