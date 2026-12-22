import { useState } from 'react';
import { PenLine, Quote, X } from 'lucide-react';
import { createDraftFromQuote, logReadingSession } from '@/db/repositories';
import { useUIStore } from '@/store/uiStore';
import type { Book } from '@/types';

interface QuoteLogModalProps {
  book: Book;
  onClose: () => void;
}

export function QuoteLogModal({ book, onClose }: QuoteLogModalProps) {
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);
  const showToast = useUIStore((s) => s.showToast);

  const [pagesInput, setPagesInput] = useState('0');
  const [quote, setQuote] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSave = async (turnIntoDraft: boolean) => {
    const trimmedQuote = quote.trim();
    const trimmedNote = note.trim();
    const parsedDelta = Math.max(0, Math.floor(Number(pagesInput) || 0));

    if (!trimmedQuote && !trimmedNote && parsedDelta === 0) {
      showToast('Isi jumlah halaman, kutipan, atau catatan pikiran terlebih dulu.');
      return;
    }

    if (turnIntoDraft && !trimmedQuote) {
      showToast('Tulis kutipan terlebih dulu untuk dijadikan draf.');
      return;
    }

    setSubmitting(true);
    try {
      await logReadingSession({
        bookId: book.id,
        deltaPages: parsedDelta,
        quote: trimmedQuote || undefined,
        note: trimmedNote || undefined,
      });

      if (turnIntoDraft) {
        const draft = await createDraftFromQuote({
          book,
          quote: trimmedQuote,
          note: trimmedNote || undefined,
        });
        onClose();
        setActiveDocumentId(draft.id);
        setActiveTab('write');
        showToast('Draf baru dibuat dari kutipan buku.');
        return;
      }

      onClose();
      showToast(
        parsedDelta > 0
          ? `Tercatat +${parsedDelta} halaman${trimmedQuote ? ' & kutipan' : ''}.`
          : 'Kutipan tersimpan di log bacaan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quote-log-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-3xl bg-surface border border-border-subtle p-5 sm:p-6 space-y-4 mb-2 sm:mb-0"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent-text flex items-center justify-center shrink-0">
              <Quote className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </span>
            <div className="min-w-0">
              <h2 id="quote-log-title" className="text-sm font-semibold text-ink">
                Catat Kutipan & Sesi
              </h2>
              <p className="text-xs text-ink-secondary truncate">
                {book.title}
                {book.author ? ` · ${book.author}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="space-y-3">
          {/* Quick page increment inside modal */}
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-canvas/60 border border-border-subtle">
            <div>
              <div className="text-xs font-medium text-ink">Tambah halaman sesi ini</div>
              <div className="font-mono-meta text-[11px] text-ink-tertiary">
                Sekarang hal. {book.currentPage} / {book.totalPages}
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPagesInput(String(n))}
                  className={`h-7 px-2.5 rounded-full font-mono-meta text-xs font-medium transition-colors cursor-pointer ${
                    pagesInput === String(n)
                      ? 'bg-accent text-[#1C1B18]'
                      : 'bg-surface border border-border-subtle text-ink-secondary hover:text-ink'
                  }`}
                >
                  +{n}
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={Math.max(0, book.totalPages - book.currentPage)}
                value={pagesInput}
                onChange={(e) => setPagesInput(e.target.value)}
                aria-label="Jumlah halaman dibaca"
                className="w-12 h-7 px-1.5 text-center rounded-lg bg-surface border border-border-subtle font-mono-meta text-xs text-ink focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Kutipan dari Buku</span>
            <textarea
              rows={3}
              autoFocus
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="Salin kalimat yang berhenti di kepalamu…"
              className="w-full p-3.5 rounded-2xl bg-canvas/60 border border-border-subtle font-prose text-[15px] italic leading-relaxed text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent resize-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">
              Catatan Pikiran (opsional)
            </span>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Apa yang terlintas setelah membaca bagian ini?"
              className="w-full p-3 rounded-2xl bg-canvas/60 border border-border-subtle text-xs leading-relaxed text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent resize-none"
            />
          </label>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 pt-1">
          <button
            type="button"
            disabled={submitting || !quote.trim()}
            onClick={() => void handleSave(true)}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full bg-accent-soft text-accent-text border border-accent/35 text-xs font-medium hover:bg-accent/20 disabled:opacity-45 transition-colors cursor-pointer"
          >
            <PenLine className="w-3.5 h-3.5" strokeWidth={1.7} />
            <span>Jadikan Draf</span>
          </button>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full border border-border-subtle text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSave(false)}
              className="h-9 px-5 rounded-full bg-nav-dark text-on-dark text-xs font-medium hover:opacity-90 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
            >
              {submitting ? 'Menyimpan…' : 'Simpan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
