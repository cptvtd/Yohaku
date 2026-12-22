import { Check, Hash, Loader2 } from 'lucide-react';
import { isVerseType } from '@/lib/docMeta';
import { estimateReadingMinutes } from '@/lib/syllables';
import type { DocType } from '@/types';

export type SaveStatus = 'saved' | 'saving' | 'dirty';

interface EditorFooterProps {
  docType: DocType;
  wordCount: number;
  todayWordsAdded: number;
  lineCount: number;
  stanzaCount: number;
  showSyllables: boolean;
  onToggleSyllables: () => void;
  saveStatus: SaveStatus;
  lastSavedAt: string | null;
}

export function EditorFooter({
  docType,
  wordCount,
  todayWordsAdded,
  lineCount,
  stanzaCount,
  showSyllables,
  onToggleSyllables,
  saveStatus,
  lastSavedAt,
}: EditorFooterProps) {
  const readingMinutes = estimateReadingMinutes(wordCount);
  const isVerse = isVerseType(docType);

  return (
    <footer className="mt-10 pt-4 border-t border-border-subtle/70 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-[11px] text-ink-tertiary font-mono-meta">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span>{wordCount} kata</span>
        {todayWordsAdded > 0 && (
          <span className="text-accent-text" title="Kata baru yang ditambahkan hari ini">
            +{todayWordsAdded} hari ini
          </span>
        )}
        <span>·</span>
        <span>{readingMinutes > 0 ? `~${readingMinutes} mnt baca` : '0 mnt baca'}</span>

        {isVerse && (
          <>
            <span>·</span>
            <span>{lineCount} baris</span>
            <span>·</span>
            <span>{stanzaCount} bait</span>
            <button
              type="button"
              onClick={onToggleSyllables}
              title="Estimasi ritme suku kata per baris (diftong ai/au/oi/ei = 1 suku kata)"
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border transition-colors cursor-pointer font-sans text-[11px] ${
                showSyllables
                  ? 'bg-accent-soft border-accent/40 text-accent-text font-medium'
                  : 'border-border-subtle text-ink-tertiary hover:text-ink-secondary hover:bg-surface-muted'
              }`}
            >
              <Hash className="w-3 h-3" strokeWidth={1.6} />
              <span>Suku kata</span>
            </button>
          </>
        )}
      </div>

      <div className="flex items-center gap-1.5 ml-auto font-sans">
        {saveStatus === 'saving' || saveStatus === 'dirty' ? (
          <>
            <Loader2 className="w-3 h-3 animate-spin text-ink-tertiary" strokeWidth={1.8} />
            <span>Menyimpan…</span>
          </>
        ) : (
          <>
            <Check className="w-3 h-3 text-accent" strokeWidth={2} />
            <span>
              Tersimpan lokal
              {lastSavedAt
                ? ` · ${new Intl.DateTimeFormat('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(lastSavedAt))}`
                : ''}
            </span>
          </>
        )}
      </div>
    </footer>
  );
}
