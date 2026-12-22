import { AlertTriangle, GitMerge, Replace, X } from 'lucide-react';
import type { YohakuBackupPayload } from '@/lib/portability';

interface ImportJsonModalProps {
  payload: YohakuBackupPayload;
  filename: string;
  onCancel: () => void;
  onConfirm: (mode: 'merge' | 'replace') => Promise<void>;
}

export function ImportJsonModal({
  payload,
  filename,
  onCancel,
  onConfirm,
}: ImportJsonModalProps) {
  const { documents, snapshots, books, readingLogs, dailyActivities } = payload.data;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-json-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-3xl bg-surface border border-border-subtle p-5 sm:p-6 space-y-4"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-accent-soft text-accent-text flex items-center justify-center shrink-0">
              <AlertTriangle className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </span>
            <div>
              <h2 id="import-json-title" className="text-sm font-semibold text-ink">
                Pilih Mode Import Backup
              </h2>
              <p className="text-xs text-ink-secondary mt-0.5 break-all">{filename}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-tertiary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        {/* Summary counts */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          <div className="px-3 py-2 rounded-xl bg-canvas/60 border border-border-subtle">
            <div className="text-ink-tertiary text-[10px] uppercase tracking-wider">Tulisan</div>
            <div className="font-mono-meta text-sm font-medium text-ink">{documents.length}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-canvas/60 border border-border-subtle">
            <div className="text-ink-tertiary text-[10px] uppercase tracking-wider">Snapshot</div>
            <div className="font-mono-meta text-sm font-medium text-ink">{snapshots.length}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-canvas/60 border border-border-subtle">
            <div className="text-ink-tertiary text-[10px] uppercase tracking-wider">Buku</div>
            <div className="font-mono-meta text-sm font-medium text-ink">{books.length}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-canvas/60 border border-border-subtle">
            <div className="text-ink-tertiary text-[10px] uppercase tracking-wider">Log Baca</div>
            <div className="font-mono-meta text-sm font-medium text-ink">{readingLogs.length}</div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-canvas/60 border border-border-subtle col-span-2">
            <div className="text-ink-tertiary text-[10px] uppercase tracking-wider">Hari Aktivitas</div>
            <div className="font-mono-meta text-sm font-medium text-ink">
              {dailyActivities.length}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void onConfirm('merge')}
            className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-border-subtle bg-canvas/50 hover:bg-accent-soft/60 hover:border-accent/40 text-left transition-colors cursor-pointer"
          >
            <GitMerge className="w-4 h-4 mt-0.5 text-accent-text shrink-0" strokeWidth={1.7} />
            <div>
              <div className="text-xs font-semibold text-ink">Merge (Gabungkan)</div>
              <div className="text-[11px] text-ink-secondary leading-relaxed">
                Menambahkan dan memperbarui catatan dari backup tanpa menghapus data lokal yang
                tidak ada di file.
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => void onConfirm('replace')}
            className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-danger/30 bg-danger-soft/45 hover:bg-danger-soft text-left transition-colors cursor-pointer"
          >
            <Replace className="w-4 h-4 mt-0.5 text-danger shrink-0" strokeWidth={1.7} />
            <div>
              <div className="text-xs font-semibold text-danger">Replace (Ganti Total)</div>
              <div className="text-[11px] text-ink-secondary leading-relaxed">
                Menghapus seluruh data saat ini dan menggantinya 100% identik dengan isi backup.
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
