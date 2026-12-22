import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { History, RotateCcw, Save, X } from 'lucide-react';
import { db } from '@/db';
import { MAX_SNAPSHOTS_PER_DOC } from '@/db/repositories';
import type { DocumentSnapshot } from '@/types';

interface SnapshotDrawerProps {
  open: boolean;
  documentId: string;
  onClose: () => void;
  onSaveManualSnapshot: () => void;
  onRestoreSnapshot: (snapshot: DocumentSnapshot) => Promise<void>;
}

const REASON_LABELS: Record<DocumentSnapshot['reason'], string> = {
  auto: 'Otomatis',
  manual: 'Manual',
  pre_restore: 'Sebelum Restore',
};

export function SnapshotDrawer({
  open,
  documentId,
  onClose,
  onSaveManualSnapshot,
  onRestoreSnapshot,
}: SnapshotDrawerProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);

  const snapshots = useLiveQuery(
    async () => {
      if (!open) return [];
      const rows = await db.snapshots.where('documentId').equals(documentId).sortBy('createdAt');
      return rows.reverse();
    },
    [open, documentId]
  );

  if (!open) return null;

  const selected =
    snapshots?.find((s) => s.id === selectedId) ?? (snapshots && snapshots[0]) ?? null;

  const handleRestore = async (snapshot: DocumentSnapshot) => {
    setRestoring(true);
    try {
      await onRestoreSnapshot(snapshot);
      onClose();
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Riwayat versi lokal"
    >
      <div
        className="w-full max-w-[460px] h-[100dvh] bg-surface border-l border-border-subtle flex flex-col"
        style={{ boxShadow: 'var(--shadow-nav)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border-subtle shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-xl bg-accent-soft text-accent-text flex items-center justify-center">
              <History className="w-4 h-4" strokeWidth={1.6} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-ink">Riwayat Versi Lokal</h2>
              <p className="text-[11px] text-ink-tertiary font-mono-meta">
                {snapshots?.length ?? 0}/{MAX_SNAPSHOTS_PER_DOC} snapshot · Ctrl+S untuk simpan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup riwayat versi"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Manual snapshot action */}
        <div className="px-5 py-3 border-b border-border-subtle bg-canvas/40 shrink-0">
          <button
            type="button"
            onClick={onSaveManualSnapshot}
            className="w-full inline-flex items-center justify-center gap-2 h-9 rounded-xl bg-surface border border-border-subtle text-xs font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-accent-text" strokeWidth={1.6} />
            <span>Simpan Snapshot Sekarang (Ctrl+S)</span>
          </button>
        </div>

        {/* Snapshot list + preview */}
        {!snapshots || snapshots.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
            <History className="w-8 h-8 text-ink-tertiary" strokeWidth={1.3} />
            <div className="text-sm font-medium text-ink">Belum ada snapshot</div>
            <p className="text-xs text-ink-secondary max-w-[260px] leading-relaxed">
              Yohaku menyimpan snapshot otomatis setiap 10 menit perubahan aktif, atau tekan{' '}
              <span className="font-mono-meta">Ctrl+S</span> kapan saja.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* List */}
            <div className="max-h-[42%] overflow-y-auto px-4 py-3 space-y-1.5 border-b border-border-subtle">
              {snapshots.map((snap) => {
                const isSelected = selected?.id === snap.id;
                const formatted = new Intl.DateTimeFormat('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                }).format(new Date(snap.createdAt));

                return (
                  <button
                    key={snap.id}
                    type="button"
                    onClick={() => setSelectedId(snap.id)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-accent-soft/70 border-accent/40'
                        : 'bg-canvas/40 border-transparent hover:bg-surface-muted'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-ink">{formatted}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-surface text-ink-secondary border border-border-subtle">
                        {REASON_LABELS[snap.reason]}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-ink-tertiary">
                      <span className="truncate">{snap.title || 'Tanpa Judul'}</span>
                      <span className="font-mono-meta shrink-0">{snap.wordCount} kata</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Preview */}
            {selected && (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="px-5 py-2.5 flex items-center justify-between gap-2 bg-canvas/30 border-b border-border-subtle shrink-0">
                  <span className="text-[11px] font-medium uppercase tracking-wider text-ink-tertiary">
                    Pratinjau Versi
                  </span>
                  <button
                    type="button"
                    disabled={restoring}
                    onClick={() => handleRestore(selected)}
                    className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-accent text-[#1C1B18] text-xs font-medium hover:bg-accent-hover disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                    <span>{restoring ? 'Memulihkan…' : 'Pulihkan Versi Ini'}</span>
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
                  <h3 className="font-prose text-xl font-medium text-ink leading-snug">
                    {selected.title || 'Tanpa Judul'}
                  </h3>
                  <div
                    className="yohaku-prose ProseMirror text-[15px] leading-[1.7] !min-h-0"
                    dangerouslySetInnerHTML={{ __html: selected.contentHtml || '<p></p>' }}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
