import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BookOpen, FileText, PenLine, Plus } from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '@/db';
import { logReadingSession } from '@/db/repositories';
import { formatDisplayDate, getDateKey, isBeforeDayCutoff } from '@/lib/dateKey';
import { formatRelativeTime, getDocTypeLabel } from '@/lib/docMeta';
import { useUIStore } from '@/store/uiStore';
import { ConsistencyGrid } from './ConsistencyGrid';
import { SegmentedArcGauge } from './SegmentedArcGauge';

type GaugeFocus = 'writing' | 'reading';

export function RhythmView() {
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const showToast = useUIStore((s) => s.showToast);

  const [gaugeFocus, setGaugeFocus] = useState<GaugeFocus>('writing');

  const settings = useLiveQuery(() => db.settings.get('singleton'), []) ?? DEFAULT_SETTINGS;
  const activities = useLiveQuery(() => db.dailyActivities.toArray(), []) ?? [];
  const latestDoc = useLiveQuery(
    () =>
      db.documents
        .orderBy('updatedAt')
        .reverse()
        .filter((d) => !d.archived)
        .first(),
    []
  );
  const activeBook = useLiveQuery(
    () =>
      db.books
        .orderBy('updatedAt')
        .reverse()
        .filter((b) => b.status === 'reading')
        .first(),
    []
  );

  const now = new Date();
  const todayKey = getDateKey(now, settings.dayCutoffHour);
  const inCutoffWindow = isBeforeDayCutoff(now, settings.dayCutoffHour);
  const todayActivity = activities.find((a) => a.dateKey === todayKey);

  const wordsAdded = todayActivity?.wordsAdded ?? 0;
  const activeMinutes = todayActivity?.activeMinutes ?? 0;
  const didWrite = todayActivity?.didWrite ?? false;
  const pagesRead = todayActivity?.pagesRead ?? 0;

  // Compute gauge metrics based on selected focus & writingGoalMode
  const dateLabel = formatDisplayDate(todayKey, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  let writingProgress = 0;
  let writingPrimary = String(wordsAdded);
  let writingUnit = 'kata';
  let writingTarget = `Target ${settings.writingGoalWords} kata`;
  let writingGoalMet = false;

  if (settings.writingGoalMode === 'minutes') {
    writingProgress = activeMinutes / Math.max(1, settings.writingGoalMinutes);
    writingPrimary = String(activeMinutes);
    writingUnit = 'menit';
    writingTarget = `Target ${settings.writingGoalMinutes} menit`;
    writingGoalMet = activeMinutes >= settings.writingGoalMinutes;
  } else if (settings.writingGoalMode === 'any_edit') {
    writingProgress = didWrite ? 1 : 0;
    writingPrimary = didWrite ? '1' : '0';
    writingUnit = 'sesi';
    writingTarget = didWrite ? 'Ritual menulis hari ini terpenuhi' : 'Mode ringan: 1 baris/bait';
    writingGoalMet = didWrite;
  } else {
    writingProgress = wordsAdded / Math.max(1, settings.writingGoalWords);
    writingPrimary = String(wordsAdded);
    writingUnit = 'kata';
    writingTarget = `Target ${settings.writingGoalWords} kata`;
    writingGoalMet = wordsAdded >= settings.writingGoalWords;
  }

  const readingProgress = pagesRead / Math.max(1, settings.readingGoalPages);
  const readingGoalMet = pagesRead >= settings.readingGoalPages;

  const handleQuickRead = async (delta: number) => {
    if (!activeBook) return;
    const result = await logReadingSession({ bookId: activeBook.id, deltaPages: delta });
    if (!result) return;
    showToast(
      result.book.status === 'finished'
        ? `Selesai membaca "${activeBook.title}".`
        : `+${result.pagesDelta} hal · "${activeBook.title}"`
    );
  };

  return (
    <section className="space-y-5">
      {/* Header */}
      <header className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-prose text-3xl md:text-4xl font-medium tracking-tight text-ink">
            Ritme
          </h1>
          <p className="text-xs sm:text-sm text-ink-secondary">
            {formatDisplayDate(todayKey, {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })}
            {inCutoffWindow
              ? ` · Cutoff 0${settings.dayCutoffHour}:00`
              : ''}
          </p>
        </div>
      </header>

      {/* Hero Dashboard Card: Segmented Semi-Circular Arc Gauge */}
      <div
        className="rounded-3xl bg-surface border border-border-subtle px-5 pt-5 pb-6 space-y-5"
        style={{ boxShadow: 'var(--shadow-card)' }}
      >
        {/* Subtle Writing / Reading switch pill */}
        <div className="flex items-center justify-center">
          <div className="inline-flex p-1 rounded-full bg-surface-muted border border-border-subtle/70">
            <button
              type="button"
              onClick={() => setGaugeFocus('writing')}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                gaugeFocus === 'writing'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Menulis
            </button>
            <button
              type="button"
              onClick={() => setGaugeFocus('reading')}
              className={`px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                gaugeFocus === 'reading'
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Membaca
            </button>
          </div>
        </div>

        <SegmentedArcGauge
          progress={gaugeFocus === 'writing' ? writingProgress : readingProgress}
          icon={gaugeFocus === 'writing' ? PenLine : BookOpen}
          dateLabel={dateLabel}
          primaryValue={gaugeFocus === 'writing' ? writingPrimary : String(pagesRead)}
          primaryUnit={gaugeFocus === 'writing' ? writingUnit : 'hal'}
          targetLabel={
            gaugeFocus === 'writing'
              ? writingTarget
              : `Target ${settings.readingGoalPages} halaman`
          }
          goalMet={gaugeFocus === 'writing' ? writingGoalMet : readingGoalMet}
        />

        {/* Compact dual-metric summary */}
        <div className="flex items-center justify-center gap-6 pt-1 text-xs text-ink-secondary">
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                writingGoalMet ? 'bg-accent' : 'bg-border-strong'
              }`}
            />
            <span className="font-mono-meta">
              {wordsAdded} kata · {activeMinutes} mnt
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${
                readingGoalMet ? 'bg-accent' : 'bg-border-strong'
              }`}
            />
            <span className="font-mono-meta">
              {pagesRead}/{settings.readingGoalPages} hal
            </span>
          </div>
        </div>

        {/* Quick Action Pill (+) */}
        <button
          type="button"
          onClick={() => setActiveModal('quick_action')}
          className="w-full h-12 rounded-full bg-surface-muted hover:bg-accent-soft text-ink hover:text-accent-text text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors active:scale-[0.99] cursor-pointer"
        >
          <Plus className="w-4 h-4" strokeWidth={2} />
          <span>Catat Tulisan atau Bacaan</span>
        </button>
      </div>

      {/* Active Cards: Latest Draft & Active Book (+1/+2/+3) */}
      <div className="grid gap-3 sm:grid-cols-2">
        {/* Latest Draft */}
        <button
          type="button"
          onClick={() => {
            if (latestDoc) {
              setActiveDocumentId(latestDoc.id);
            }
            setActiveTab('write');
          }}
          className="rounded-2xl bg-surface border border-border-subtle hover:border-border-strong p-4 text-left space-y-2.5 transition-colors cursor-pointer"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-tertiary">
            <span className="inline-flex items-center gap-1.5 font-medium uppercase tracking-wider">
              <FileText className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
              Draf Terakhir
            </span>
            {latestDoc && (
              <span className="font-mono-meta">{formatRelativeTime(latestDoc.updatedAt)}</span>
            )}
          </div>
          {latestDoc ? (
            <div className="space-y-1">
              <div className="font-prose text-lg font-medium text-ink truncate">
                {latestDoc.title || 'Tanpa Judul'}
              </div>
              <div className="text-xs text-ink-secondary font-mono-meta">
                {getDocTypeLabel(latestDoc.type)} · {latestDoc.wordCount} kata
              </div>
            </div>
          ) : (
            <div className="text-xs text-ink-secondary">
              Belum ada draf. Ketuk untuk mulai menulis.
            </div>
          )}
        </button>

        {/* Active Book with quick +1/+2/+3 */}
        <div
          className="rounded-2xl bg-surface border border-border-subtle p-4 space-y-2.5"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] text-ink-tertiary">
            <button
              type="button"
              onClick={() => setActiveTab('reading')}
              className="inline-flex items-center gap-1.5 font-medium uppercase tracking-wider hover:text-ink transition-colors cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-accent" strokeWidth={1.6} />
              Buku Aktif
            </button>
            {activeBook && (
              <span className="font-mono-meta">
                {activeBook.currentPage}/{activeBook.totalPages} hal
              </span>
            )}
          </div>

          {activeBook ? (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('reading')}
                className="block w-full text-left font-prose text-lg font-medium text-ink truncate hover:text-accent-text transition-colors cursor-pointer"
              >
                {activeBook.title}
              </button>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    onClick={() => void handleQuickRead(delta)}
                    className="h-7 px-3 rounded-full bg-surface-muted hover:bg-accent-soft hover:text-accent-text font-mono-meta text-xs font-medium text-ink transition-colors active:scale-95 cursor-pointer"
                  >
                    +{delta}
                  </button>
                ))}
                <span className="ml-auto text-[11px] text-ink-tertiary">halaman</span>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setActiveTab('reading')}
              className="text-xs text-ink-secondary hover:text-accent-text transition-colors cursor-pointer"
            >
              Belum ada buku aktif. Tambah buku di tab Bacaan.
            </button>
          )}
        </div>
      </div>

      {/* Consistency Grid (30d / 12w) */}
      <ConsistencyGrid activities={activities} settings={settings} />
    </section>
  );
}
