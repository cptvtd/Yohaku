import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BookOpen,
  Check,
  Edit3,
  PenLine,
  Plus,
  Quote,
  Trash2,
} from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '@/db';
import {
  createBook,
  createDraftFromQuote,
  deleteBookAndLogs,
  deleteReadingLog,
  logReadingSession,
  updateBook,
} from '@/db/repositories';
import { getDateKey } from '@/lib/dateKey';
import { useUIStore } from '@/store/uiStore';
import type { Book, BookStatus } from '@/types';
import { DeleteConfirmModal } from '@/components/vault/DeleteConfirmModal';
import { BookFormModal } from './BookFormModal';
import { QuoteLogModal } from './QuoteLogModal';

type BookFilter = 'all' | BookStatus;

const FILTER_TABS: { value: BookFilter; label: string }[] = [
  { value: 'all', label: 'Semua' },
  { value: 'reading', label: 'Sedang Dibaca' },
  { value: 'queue', label: 'Antrean' },
  { value: 'finished', label: 'Selesai' },
];

const STATUS_BADGE: Record<BookStatus, { label: string; className: string }> = {
  reading: {
    label: 'Sedang Dibaca',
    className: 'bg-accent-soft text-accent-text',
  },
  queue: {
    label: 'Antrean',
    className: 'bg-surface-muted text-ink-secondary',
  },
  finished: {
    label: 'Selesai',
    className: 'bg-nav-dark text-on-dark',
  },
};

export function ReadingView() {
  const showToast = useUIStore((s) => s.showToast);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);

  const [filter, setFilter] = useState<BookFilter>('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [quoteBook, setQuoteBook] = useState<Book | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Book | null>(null);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [manualPageValue, setManualPageValue] = useState('');

  const settings = useLiveQuery(() => db.settings.get('singleton'), []) ?? DEFAULT_SETTINGS;
  const books = useLiveQuery(() => db.books.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const allLogs = useLiveQuery(() => db.readingLogs.orderBy('createdAt').reverse().toArray(), []) ?? [];

  const todayKey = getDateKey(new Date(), settings.dayCutoffHour);
  const todayActivity = useLiveQuery(() => db.dailyActivities.get(todayKey), [todayKey]);
  const todayPages = todayActivity?.pagesRead ?? 0;

  const filteredBooks = useMemo(() => {
    const list = filter === 'all' ? books : books.filter((b) => b.status === filter);
    const order: Record<BookStatus, number> = { reading: 0, queue: 1, finished: 2 };
    return [...list].sort((a, b) => {
      if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [books, filter]);

  const recentQuoteLogs = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    return allLogs
      .filter((log) => Boolean(log.quote && log.quote.trim()))
      .slice(0, 12)
      .map((log) => ({ log, book: bookMap.get(log.bookId) }))
      .filter((entry): entry is { log: (typeof allLogs)[number]; book: Book } => Boolean(entry.book));
  }, [allLogs, books]);

  const handleSaveBook = async (data: {
    title: string;
    author: string;
    totalPages: number;
    currentPage: number;
    status: BookStatus;
  }) => {
    if (editingBook) {
      await updateBook(editingBook.id, data);
      showToast('Detail buku diperbarui.');
    } else {
      await createBook(data);
      showToast('Buku ditambahkan ke rak bacaan.');
    }
    setEditingBook(null);
  };

  const handleQuickIncrement = async (book: Book, delta: number) => {
    if (book.currentPage >= book.totalPages) return;
    const result = await logReadingSession({ bookId: book.id, deltaPages: delta });
    if (!result) return;
    if (result.book.status === 'finished' && book.status !== 'finished') {
      showToast(`Selesai membaca "${book.title}".`);
    } else {
      showToast(`+${result.pagesDelta} hal · "${book.title}"`);
    }
  };

  const startManualPageEdit = (book: Book) => {
    setEditingPageId(book.id);
    setManualPageValue(String(book.currentPage));
  };

  const commitManualPage = async (book: Book) => {
    setEditingPageId(null);
    const parsed = Math.floor(Number(manualPageValue));
    if (!Number.isFinite(parsed)) return;
    const clamped = Math.max(0, Math.min(book.totalPages, parsed));
    if (clamped === book.currentPage) return;

    if (clamped > book.currentPage) {
      const result = await logReadingSession({ bookId: book.id, targetPage: clamped });
      if (result) {
        showToast(
          result.book.status === 'finished' && book.status !== 'finished'
            ? `Selesai membaca "${book.title}".`
            : `Halaman diperbarui ke ${result.book.currentPage} (+${result.pagesDelta}).`
        );
      }
    } else {
      await updateBook(book.id, { currentPage: clamped });
      showToast(`Halaman dikoreksi ke ${clamped}.`);
    }
  };

  const handleTurnQuoteToDraft = async (book: Book, quote: string, note?: string) => {
    const draft = await createDraftFromQuote({ book, quote, note });
    setActiveDocumentId(draft.id);
    setActiveTab('write');
    showToast('Draf baru dibuat dari kutipan buku.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    await deleteBookAndLogs(id);
    showToast('Buku dan log bacaannya dihapus.');
  };

  const goalPercent = Math.min(
    100,
    Math.round((todayPages / Math.max(1, settings.readingGoalPages)) * 100)
  );

  return (
    <section className="space-y-6">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-prose text-3xl md:text-4xl font-medium tracking-tight text-ink">
            Bacaan
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            Target harian{' '}
            <span className="font-mono-meta text-ink">
              {todayPages} / {settings.readingGoalPages}
            </span>{' '}
            halaman
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingBook(null);
            setFormOpen(true);
          }}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-accent text-[#1C1B18] text-sm font-medium hover:bg-accent-hover active:scale-[0.98] transition-all cursor-pointer shrink-0"
          style={{ boxShadow: 'var(--shadow-accent)' }}
        >
          <Plus className="w-4 h-4" strokeWidth={2.1} />
          <span>Buku</span>
        </button>
      </header>

      {/* Subtle today progress bar */}
      <div
        className="rounded-2xl bg-surface border border-border-subtle p-4 flex items-center justify-between gap-4"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary">Progres bacaan hari ini</span>
            <span className="font-mono-meta font-medium text-ink">
              {todayPages} / {settings.readingGoalPages} hal
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out"
              style={{ width: `${goalPercent}%` }}
            />
          </div>
        </div>
        {todayPages >= settings.readingGoalPages && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-accent-soft text-accent-text text-[11px] font-medium shrink-0">
            <Check className="w-3 h-3" strokeWidth={2.2} />
            <span>Tercapai</span>
          </span>
        )}
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        {FILTER_TABS.map((tab) => {
          const active = filter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => setFilter(tab.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active
                  ? 'bg-nav-dark text-on-dark'
                  : 'bg-surface border border-border-subtle text-ink-secondary hover:text-ink hover:bg-surface-muted'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Books List */}
      {filteredBooks.length > 0 ? (
        <div className="space-y-3">
          {filteredBooks.map((book) => {
            const pct = Math.min(
              100,
              Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100)
            );
            const badge = STATUS_BADGE[book.status];
            const isFinished = book.currentPage >= book.totalPages;
            const isEditingPage = editingPageId === book.id;

            return (
              <article
                key={book.id}
                className="rounded-2xl bg-surface border border-border-subtle p-4 sm:p-5 space-y-4"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                {/* Top row: Title, author, status, actions */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-prose text-xl font-medium text-ink leading-snug">
                        {book.title}
                      </h2>
                      <span
                        className={`text-[10px] px-2.5 py-0.5 rounded-full font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    {book.author && (
                      <p className="text-xs text-ink-secondary">{book.author}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBook(book);
                        setFormOpen(true);
                      }}
                      title="Edit buku"
                      aria-label="Edit buku"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-ink-tertiary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(book)}
                      title="Hapus buku"
                      aria-label="Hapus buku"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-ink-tertiary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>

                {/* Progress bar & manual page input */}
                <div className="space-y-2">
                  <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 ease-out ${
                        book.status === 'finished' ? 'bg-ink' : 'bg-accent'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 text-ink-secondary">
                      {isEditingPage ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void commitManualPage(book);
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="number"
                            autoFocus
                            min={0}
                            max={book.totalPages}
                            value={manualPageValue}
                            onChange={(e) => setManualPageValue(e.target.value)}
                            onBlur={() => void commitManualPage(book)}
                            aria-label="Edit halaman saat ini"
                            className="w-16 h-6 px-2 rounded-md bg-canvas border border-accent font-mono-meta text-xs text-ink focus:outline-none"
                          />
                          <span className="font-mono-meta text-ink-tertiary">
                            / {book.totalPages} hal
                          </span>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startManualPageEdit(book)}
                          title="Klik untuk edit halaman manual"
                          className="font-mono-meta text-ink hover:text-accent-text underline decoration-dotted decoration-border-strong underline-offset-4 cursor-pointer"
                        >
                          {book.currentPage} / {book.totalPages} hal
                        </button>
                      )}
                      <span className="font-mono-meta text-ink-tertiary">· {pct}%</span>
                    </div>

                    {/* Quick +1 / +2 / +3 and Quote button */}
                    <div className="flex items-center gap-1.5">
                      {!isFinished && (
                        <>
                          {[1, 2, 3].map((delta) => (
                            <button
                              key={delta}
                              type="button"
                              onClick={() => void handleQuickIncrement(book, delta)}
                              className="h-7 px-2.5 rounded-full bg-surface-muted hover:bg-accent-soft hover:text-accent-text font-mono-meta text-[11px] font-medium text-ink transition-colors active:scale-95 cursor-pointer"
                            >
                              +{delta}
                            </button>
                          ))}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setQuoteBook(book)}
                        className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full border border-border-subtle bg-surface hover:bg-accent-soft/70 hover:border-accent/40 hover:text-accent-text text-[11px] font-medium text-ink-secondary transition-colors cursor-pointer"
                      >
                        <Quote className="w-3 h-3" strokeWidth={1.7} />
                        <span>Kutipan</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-surface border border-dashed border-border-strong p-8 text-center space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-surface-muted text-ink-tertiary flex items-center justify-center mx-auto">
            <BookOpen className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div className="space-y-1">
            <h2 className="text-sm font-medium text-ink">
              {filter === 'all' ? 'Rak bacaan masih kosong' : 'Tidak ada buku di kategori ini'}
            </h2>
            <p className="text-xs text-ink-secondary">
              Tambahkan buku yang sedang kamu baca untuk mulai mencatat 1–3 halaman sebelum tidur.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingBook(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-surface-muted hover:bg-accent-soft hover:text-accent-text text-xs font-medium text-ink transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.8} />
            <span>Tambah Buku Pertama</span>
          </button>
        </div>
      )}

      {/* Recent Quotes & Thoughts */}
      {recentQuoteLogs.length > 0 && (
        <div className="space-y-3 pt-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-ink-tertiary px-1">
            Kutipan & Catatan Terbaru
          </h2>
          <div className="space-y-2.5">
            {recentQuoteLogs.map(({ log, book }) => (
              <div
                key={log.id}
                className="rounded-2xl bg-surface border border-border-subtle p-4 space-y-2.5"
                style={{ boxShadow: 'var(--shadow-card)' }}
              >
                <blockquote className="border-l-2 border-accent pl-3.5 font-prose text-[15px] italic leading-relaxed text-ink">
                  {log.quote}
                </blockquote>
                {log.note && (
                  <p className="text-xs text-ink-secondary leading-relaxed pl-3.5">{log.note}</p>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-ink-tertiary">
                    <span className="font-medium text-ink-secondary">{book.title}</span>
                    {book.author ? ` · ${book.author}` : ''}
                    <span className="font-mono-meta"> · {log.dateKey}</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void handleTurnQuoteToDraft(book, log.quote ?? '', log.note)
                      }
                      className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-accent-soft text-accent-text text-[11px] font-medium hover:bg-accent/25 transition-colors cursor-pointer"
                    >
                      <PenLine className="w-3 h-3" strokeWidth={1.7} />
                      <span>Jadikan Draf</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteReadingLog(log.id)}
                      title="Hapus kutipan"
                      aria-label="Hapus kutipan"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-ink-tertiary hover:text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {formOpen && (
        <BookFormModal
          book={editingBook}
          onClose={() => {
            setFormOpen(false);
            setEditingBook(null);
          }}
          onSave={handleSaveBook}
        />
      )}

      {quoteBook && (
        <QuoteLogModal book={quoteBook} onClose={() => setQuoteBook(null)} />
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
