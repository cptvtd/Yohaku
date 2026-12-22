import { useState } from 'react';
import { BookOpen, X } from 'lucide-react';
import type { Book, BookStatus } from '@/types';

interface BookFormModalProps {
  book?: Book | null;
  onClose: () => void;
  onSave: (data: {
    title: string;
    author: string;
    totalPages: number;
    currentPage: number;
    status: BookStatus;
  }) => Promise<void>;
}

const STATUS_OPTIONS: { value: BookStatus; label: string }[] = [
  { value: 'reading', label: 'Sedang Dibaca' },
  { value: 'queue', label: 'Antrean' },
  { value: 'finished', label: 'Selesai' },
];

export function BookFormModal({ book, onClose, onSave }: BookFormModalProps) {
  const [title, setTitle] = useState(book?.title ?? '');
  const [author, setAuthor] = useState(book?.author ?? '');
  const [totalPages, setTotalPages] = useState(String(book?.totalPages ?? 200));
  const [currentPage, setCurrentPage] = useState(String(book?.currentPage ?? 0));
  const [status, setStatus] = useState<BookStatus>(book?.status ?? 'reading');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Judul buku tidak boleh kosong.');
      return;
    }

    const parsedTotal = Number(totalPages);
    const parsedCurrent = Number(currentPage || 0);
    if (!Number.isFinite(parsedTotal) || parsedTotal < 1) {
      setError('Total halaman minimal 1.');
      return;
    }
    if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      setError('Halaman saat ini tidak valid.');
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSave({
        title: title.trim(),
        author: author.trim(),
        totalPages: Math.floor(parsedTotal),
        currentPage: Math.min(Math.floor(parsedTotal), Math.floor(parsedCurrent)),
        status,
      });
      onClose();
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
      aria-labelledby="book-form-title"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-3xl bg-surface border border-border-subtle p-5 sm:p-6 space-y-4 mb-2 sm:mb-0"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-accent-soft text-accent-text flex items-center justify-center shrink-0">
              <BookOpen className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </span>
            <div>
              <h2 id="book-form-title" className="text-sm font-semibold text-ink">
                {book ? 'Edit Buku' : 'Tambah Buku Baru'}
              </h2>
              <p className="text-xs text-ink-secondary">
                Tersimpan lokal di rak bacaanmu.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog"
            className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.6} />
          </button>
        </div>

        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Judul Buku</span>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mis. Laskar Pelangi, Laut Bercerita…"
              className="w-full h-10 px-3.5 rounded-xl bg-canvas/60 border border-border-subtle text-sm text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-ink-secondary">Penulis</span>
            <input
              type="text"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Nama penulis (opsional)"
              className="w-full h-10 px-3.5 rounded-xl bg-canvas/60 border border-border-subtle text-sm text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">Halaman Saat Ini</span>
              <input
                type="number"
                min={0}
                value={currentPage}
                onChange={(e) => setCurrentPage(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-canvas/60 border border-border-subtle font-mono-meta text-sm text-ink focus:outline-none focus:border-accent"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-ink-secondary">Total Halaman</span>
              <input
                type="number"
                min={1}
                value={totalPages}
                onChange={(e) => setTotalPages(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-canvas/60 border border-border-subtle font-mono-meta text-sm text-ink focus:outline-none focus:border-accent"
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-ink-secondary">Status Bacaan</span>
            <div className="grid grid-cols-3 gap-1.5">
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatus(opt.value)}
                    className={`h-9 px-2 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-accent-soft border-accent/45 text-accent-text'
                        : 'bg-canvas/50 border-border-subtle text-ink-secondary hover:text-ink hover:bg-surface-muted'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs text-danger bg-danger-soft px-3 py-2 rounded-xl">{error}</p>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-full border border-border-subtle text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="h-9 px-5 rounded-full bg-nav-dark text-on-dark text-xs font-medium hover:opacity-90 disabled:opacity-50 active:scale-[0.98] transition-all cursor-pointer"
          >
            {submitting ? 'Menyimpan…' : book ? 'Simpan Perubahan' : 'Tambah Buku'}
          </button>
        </div>
      </form>
    </div>
  );
}
