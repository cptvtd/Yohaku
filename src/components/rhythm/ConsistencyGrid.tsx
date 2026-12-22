import { useMemo, useState } from 'react';
import { formatDisplayDate, getLastNDaysKeys } from '@/lib/dateKey';
import type { AppSettings, DailyActivity } from '@/types';

type GridRange = '30d' | '12w';

interface ConsistencyGridProps {
  activities: DailyActivity[];
  settings: AppSettings;
}

function getWritingLevel(activity: DailyActivity | undefined, settings: AppSettings): 0 | 1 | 2 | 3 {
  if (!activity || (!activity.didWrite && activity.wordsAdded === 0 && activity.activeMinutes === 0)) {
    return 0;
  }
  if (activity.writingGoalMet) return 3;

  const ratio =
    settings.writingGoalMode === 'minutes'
      ? activity.activeMinutes / Math.max(1, settings.writingGoalMinutes)
      : activity.wordsAdded / Math.max(1, settings.writingGoalWords);

  if (ratio >= 0.5) return 2;
  return 1;
}

function getReadingLevel(activity: DailyActivity | undefined, settings: AppSettings): 0 | 1 | 2 | 3 {
  if (!activity || activity.pagesRead <= 0) return 0;
  if (activity.readingGoalMet) return 3;

  const ratio = activity.pagesRead / Math.max(1, settings.readingGoalPages);
  if (ratio >= 0.5) return 2;
  return 1;
}

const LEVEL_STYLES: Record<0 | 1 | 2 | 3, React.CSSProperties> = {
  0: { backgroundColor: 'var(--bg-surface-muted)' },
  1: { backgroundColor: 'rgba(242, 140, 92, 0.30)' },
  2: { backgroundColor: 'rgba(242, 140, 92, 0.62)' },
  3: { backgroundColor: 'var(--accent)' },
};

export function ConsistencyGrid({ activities, settings }: ConsistencyGridProps) {
  const [range, setRange] = useState<GridRange>('30d');
  const [inspectedKey, setInspectedKey] = useState<string | null>(null);

  const activityMap = useMemo(() => {
    const map = new Map<string, DailyActivity>();
    for (const row of activities) {
      map.set(row.dateKey, row);
    }
    return map;
  }, [activities]);

  const dateKeys = useMemo(() => {
    const days = range === '30d' ? 30 : 84;
    return getLastNDaysKeys(days, new Date(), settings.dayCutoffHour);
  }, [range, settings.dayCutoffHour]);

  const weeklySummary = useMemo(() => {
    const last7 = getLastNDaysKeys(7, new Date(), settings.dayCutoffHour);
    let writingDays = 0;
    let wordsTotal = 0;
    let minutesTotal = 0;
    let readingDays = 0;
    let pagesTotal = 0;

    for (const key of last7) {
      const a = activityMap.get(key);
      if (!a) continue;
      if (a.didWrite || a.wordsAdded > 0 || a.activeMinutes > 0) writingDays += 1;
      wordsTotal += a.wordsAdded;
      minutesTotal += a.activeMinutes;
      if (a.pagesRead > 0) readingDays += 1;
      pagesTotal += a.pagesRead;
    }

    return { writingDays, wordsTotal, minutesTotal, readingDays, pagesTotal };
  }, [activityMap, settings.dayCutoffHour]);

  const inspectedActivity = inspectedKey ? activityMap.get(inspectedKey) : undefined;
  const gridColsClass =
    range === '30d' ? 'grid-cols-10 sm:grid-cols-[repeat(15,minmax(0,1fr))]' : 'grid-cols-12';

  const renderRow = (label: string, kind: 'writing' | 'reading') => (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-ink-secondary">{label}</span>
        <span className="font-mono-meta text-ink-tertiary">
          {kind === 'writing'
            ? `${dateKeys.filter((k) => getWritingLevel(activityMap.get(k), settings) > 0).length} hari aktif`
            : `${dateKeys.filter((k) => getReadingLevel(activityMap.get(k), settings) > 0).length} hari aktif`}
        </span>
      </div>
      <div className={`grid gap-1.5 ${gridColsClass}`}>
        {dateKeys.map((key) => {
          const activity = activityMap.get(key);
          const level =
            kind === 'writing'
              ? getWritingLevel(activity, settings)
              : getReadingLevel(activity, settings);
          const isInspected = inspectedKey === key;

          return (
            <button
              key={`${kind}-${key}`}
              type="button"
              onMouseEnter={() => setInspectedKey(key)}
              onFocus={() => setInspectedKey(key)}
              onClick={() => setInspectedKey(key)}
              aria-label={`${label} ${key}`}
              className={`aspect-square rounded-[5px] transition-transform cursor-pointer ${
                isInspected ? 'ring-1 ring-ink scale-110' : ''
              }`}
              style={LEVEL_STYLES[level]}
            />
          );
        })}
      </div>
    </div>
  );

  return (
    <section
      className="rounded-2xl bg-surface border border-border-subtle p-5 space-y-5"
      style={{ boxShadow: 'var(--shadow-card)' }}
    >
      {/* Header + range toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-ink">Konsistensi</h2>
          <p className="text-xs text-ink-secondary">
            Catatan tenang {range === '30d' ? '30 hari' : '12 minggu'} terakhir.
          </p>
        </div>

        <div className="inline-flex p-0.5 rounded-full bg-surface-muted border border-border-subtle/70">
          {(['30d', '12w'] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setRange(option)}
              className={`px-3 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                range === option
                  ? 'bg-surface text-ink shadow-sm'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              {option === '30d' ? '30 Hari' : '12 Minggu'}
            </button>
          ))}
        </div>
      </div>

      {/* Rows: Menulis & Membaca */}
      <div className="space-y-4">
        {renderRow('Menulis', 'writing')}
        {renderRow('Membaca', 'reading')}
      </div>

      {/* Scale legend + inspected cell readout */}
      <div className="pt-3 border-t border-border-subtle flex flex-wrap items-center justify-between gap-3 text-[11px] text-ink-tertiary">
        <div className="min-w-0">
          {inspectedKey ? (
            <span>
              <span className="font-medium text-ink-secondary">
                {formatDisplayDate(inspectedKey, { day: 'numeric', month: 'short' })}
              </span>
              {' · '}
              <span className="font-mono-meta">
                {inspectedActivity?.wordsAdded ?? 0} kata ·{' '}
                {inspectedActivity?.activeMinutes ?? 0} mnt ·{' '}
                {inspectedActivity?.pagesRead ?? 0} hal
              </span>
            </span>
          ) : (
            <span>Sentuh atau arahkan ke kotak untuk melihat rincian tanggal.</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span>Kurang</span>
          {([0, 1, 2, 3] as const).map((lvl) => (
            <span
              key={lvl}
              className="w-2.5 h-2.5 rounded-[3px] inline-block"
              style={LEVEL_STYLES[lvl]}
            />
          ))}
          <span>Tercapai</span>
        </div>
      </div>

      {/* Calm factual weekly summary (no noisy gamification) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <div className="px-3.5 py-2.5 rounded-xl bg-canvas/60 border border-border-subtle/70 flex items-center justify-between gap-2 text-xs">
          <span className="text-ink-secondary">7 hari · Menulis</span>
          <span className="font-mono-meta text-ink">
            {weeklySummary.writingDays}/7 hari · {weeklySummary.wordsTotal} kata
          </span>
        </div>
        <div className="px-3.5 py-2.5 rounded-xl bg-canvas/60 border border-border-subtle/70 flex items-center justify-between gap-2 text-xs">
          <span className="text-ink-secondary">7 hari · Membaca</span>
          <span className="font-mono-meta text-ink">
            {weeklySummary.readingDays}/7 hari · {weeklySummary.pagesTotal} hal
          </span>
        </div>
      </div>
    </section>
  );
}
