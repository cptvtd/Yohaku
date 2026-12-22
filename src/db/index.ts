import Dexie, { type EntityTable } from 'dexie';
import type {
  AppSettings,
  Book,
  DailyActivity,
  DocumentSnapshot,
  ReadingLog,
  WritingDocument,
} from '@/types';

export type {
  AppSettings,
  Book,
  BookStatus,
  DailyActivity,
  DocStatus,
  DocType,
  DocumentSnapshot,
  NavTab,
  ReadingLog,
  ThemeMode,
  WritingDocument,
  WritingGoalMode,
} from '@/types';

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'singleton',
  theme: 'system',
  dayCutoffHour: 4,
  writingGoalMode: 'words',
  writingGoalWords: 150,
  writingGoalMinutes: 10,
  readingGoalPages: 2,
  typewriterMode: false,
  editorFontSize: 'md',
};

const WELCOME_DOC_ID = 'yohaku-welcome-guide';

function createWelcomeDocument(): WritingDocument {
  const now = new Date().toISOString();
  const contentHtml = [
    '<p>Selamat datang di <strong>Yohaku (余白)</strong> — ruang hening untuk menulis esai, puisi, prosa puisi, dan lirik tanpa distraksi.</p>',
    '<p>Di dalam tradisi estetika Jepang, <em>yohaku</em> berarti ruang kosong yang bernapas. Seluruh catatanmu tersimpan 100% lokal di perangkat ini tanpa server pribadi.</p>',
    '<blockquote><p>Menulis tidak selalu tentang menambah kata, melainkan memberi jeda agar pikiran yang jujur sempat terdengar.</p></blockquote>',
  ].join('');

  const contentText =
    'Selamat datang di Yohaku (余白) — ruang hening untuk menulis esai, puisi, prosa puisi, dan lirik tanpa distraksi. Di dalam tradisi estetika Jepang, yohaku berarti ruang kosong yang bernapas. Seluruh catatanmu tersimpan 100% lokal di perangkat ini tanpa server pribadi. Menulis tidak selalu tentang menambah kata, melainkan memberi jeda agar pikiran yang jujur sempat terdengar.';

  return {
    id: WELCOME_DOC_ID,
    title: 'Selamat Datang di Yohaku',
    subtitle: 'Ruang kosong untuk menulis dan menjaga ritme bacaan malam.',
    type: 'essay',
    status: 'draft',
    tags: ['panduan', 'yohaku'],
    contentHtml,
    contentText,
    wordCount: contentText.trim().split(/\s+/).length,
    useParagraphIndent: false,
    showSyllables: false,
    pinned: true,
    createdAt: now,
    updatedAt: now,
    archived: false,
  };
}

export class YohakuDB extends Dexie {
  documents!: EntityTable<WritingDocument, 'id'>;
  snapshots!: EntityTable<DocumentSnapshot, 'id'>;
  books!: EntityTable<Book, 'id'>;
  readingLogs!: EntityTable<ReadingLog, 'id'>;
  dailyActivities!: EntityTable<DailyActivity, 'dateKey'>;
  settings!: EntityTable<AppSettings, 'id'>;

  constructor() {
    super('yohaku-db');

    this.version(1).stores({
      documents: 'id, type, status, updatedAt, createdAt, pinned, archived, *tags',
      snapshots: 'id, documentId, createdAt, reason',
      books: 'id, status, updatedAt, createdAt',
      readingLogs: 'id, bookId, dateKey, createdAt',
      dailyActivities: 'dateKey',
      settings: 'id',
    });
  }
}

export const db = new YohakuDB();

let seedPromise: Promise<void> | null = null;

/**
 * Menginisialisasi data awal (settings default & 1 dokumen panduan singkat)
 * secara idempoten agar aman dipanggil saat aplikasi boot maupun StrictMode.
 */
export function ensureSeedData(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      await db.transaction('rw', db.settings, db.documents, async () => {
        const existingSettings = await db.settings.get('singleton');
        if (!existingSettings) {
          await db.settings.put(DEFAULT_SETTINGS);
        }

        const docCount = await db.documents.count();
        if (docCount === 0) {
          await db.documents.put(createWelcomeDocument());
        }
      });
    })().catch((error) => {
      seedPromise = null;
      throw error;
    });
  }

  return seedPromise;
}
