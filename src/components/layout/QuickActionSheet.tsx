import { BookPlus, PenLine, X } from 'lucide-react';
import { createDocument } from '@/db/repositories';
import { DOC_TYPE_OPTIONS } from '@/lib/docMeta';
import { useUIStore } from '@/store/uiStore';
import type { DocType } from '@/types';

export function QuickActionSheet() {
  const activeModal = useUIStore((s) => s.activeModal);
  const closeModal = useUIStore((s) => s.closeModal);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);

  if (activeModal !== 'quick_action') return null;

  const handleNewWriting = async (type: DocType = 'essay') => {
    closeModal();
    const doc = await createDocument({ type });
    setActiveDocumentId(doc.id);
    setActiveTab('write');
  };

  const handleReadingAction = () => {
    closeModal();
    setActiveTab('reading');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={closeModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-action-title"
    >
      <div
        className="w-full max-w-[380px] rounded-3xl bg-surface border border-border-subtle p-5 mb-2 md:mb-0"
        style={{ boxShadow: 'var(--shadow-nav)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="quick-action-title" className="text-base font-semibold text-ink">
              Mulai Cepat
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Pilih ritual yang ingin kamu catat hari ini.
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>

        <div className="space-y-3">
          <div className="rounded-2xl border border-border-subtle bg-canvas/60 p-3 space-y-2.5">
            <button
              type="button"
              onClick={() => void handleNewWriting('essay')}
              className="w-full flex items-center gap-3.5 text-left group cursor-pointer"
            >
              <span className="w-10 h-10 rounded-xl bg-accent text-[#1C1B18] flex items-center justify-center shrink-0">
                <PenLine className="w-[18px] h-[18px]" strokeWidth={1.7} />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-medium text-ink group-hover:text-accent-text transition-colors">
                  Tulisan Baru
                </div>
                <div className="text-xs text-ink-secondary">
                  Langsung buka studio menulis bebas distraksi
                </div>
              </div>
            </button>

            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border-subtle/70">
              {DOC_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => void handleNewWriting(opt.value)}
                  className="px-2.5 py-1 rounded-full bg-surface border border-border-subtle text-[11px] font-medium text-ink-secondary hover:text-accent-text hover:border-accent/40 hover:bg-accent-soft/60 transition-colors cursor-pointer"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleReadingAction}
            className="w-full flex items-center gap-3.5 p-3.5 rounded-2xl border border-border-subtle bg-canvas/60 hover:bg-surface-muted text-left transition-colors cursor-pointer"
          >
            <span className="w-10 h-10 rounded-xl bg-nav-dark text-on-dark flex items-center justify-center shrink-0">
              <BookPlus className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-medium text-ink">Catat Bacaan</div>
              <div className="text-xs text-ink-secondary">
                Tambah 1–3 halaman & kutipan malam
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
