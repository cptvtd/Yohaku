import { Trash2, X } from 'lucide-react';

interface DeleteConfirmModalProps {
  title: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function DeleteConfirmModal({ title, onCancel, onConfirm }: DeleteConfirmModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-confirm-title"
    >
      <div
        className="w-full max-w-[380px] rounded-3xl bg-surface border border-border-subtle p-5 space-y-4"
        style={{ boxShadow: 'var(--shadow-nav)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl bg-danger-soft text-danger flex items-center justify-center shrink-0">
              <Trash2 className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </span>
            <div>
              <h2 id="delete-confirm-title" className="text-sm font-semibold text-ink">
                Hapus tulisan permanen?
              </h2>
              <p className="text-xs text-ink-secondary mt-1 leading-relaxed">
                <strong className="text-ink font-medium">{title || 'Tanpa Judul'}</strong> beserta
                seluruh snapshot lokalnya akan dihapus dari perangkat ini.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Batal"
            className="w-7 h-7 rounded-full flex items-center justify-center text-ink-tertiary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-full border border-border-subtle text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="h-9 px-4 rounded-full bg-danger text-white text-xs font-medium hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
          >
            Hapus Permanen
          </button>
        </div>
      </div>
    </div>
  );
}
