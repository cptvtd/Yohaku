import { db, DEFAULT_SETTINGS } from '@/db';
import { getDateKey } from '@/lib/dateKey';
import type {
  AppSettings,
  Book,
  BookStatus,
  DailyActivity,
  DocStatus,
  DocType,
  DocumentSnapshot,
  ReadingLog,
  WritingDocument,
} from '@/types';

export const MAX_SNAPSHOTS_PER_DOC = 20;

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function extractPlainTextFromHtml(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // Sisipkan spasi/newline agar kata antar tag blok & <br> tidak menempel
  doc.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
  doc
    .querySelectorAll('p, h1, h2, h3, h4, blockquote, li, div')
    .forEach((el) => el.append('\n'));
  return (doc.body.textContent ?? '').replace(/\r\n/g, '\n').trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export async function createDocument(options?: {
  title?: string;
  subtitle?: string;
  type?: DocType;
  status?: DocStatus;
  tags?: string[];
  contentHtml?: string;
}): Promise<WritingDocument> {
  const now = new Date().toISOString();
  const contentHtml = options?.contentHtml ?? '<p></p>';
  const contentText = extractPlainTextFromHtml(contentHtml);
  const type = options?.type ?? 'essay';

  const doc: WritingDocument = {
    id: generateId(),
    title: options?.title ?? '',
    subtitle: options?.subtitle ?? '',
    type,
    status: options?.status ?? 'draft',
    tags: options?.tags ?? [],
    contentHtml,
    contentText,
    wordCount: countWords(contentText),
    useParagraphIndent: false,
    showSyllables: false,
    pinned: false,
    createdAt: now,
    updatedAt: now,
    archived: false,
  };

  await db.documents.add(doc);
  return doc;
}

export async function updateDocument(
  id: string,
  patch: Partial<
    Pick<
      WritingDocument,
      | 'title'
      | 'subtitle'
      | 'type'
      | 'status'
      | 'tags'
      | 'contentHtml'
      | 'contentText'
      | 'wordCount'
      | 'useParagraphIndent'
      | 'showSyllables'
      | 'pinned'
      | 'archived'
    >
  >
): Promise<void> {
  await db.documents.update(id, {
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function togglePinDocument(id: string): Promise<boolean> {
  const doc = await db.documents.get(id);
  if (!doc) return false;
  const next = !doc.pinned;
  await db.documents.update(id, { pinned: next });
  return next;
}

export async function deleteDocumentAndSnapshots(id: string): Promise<void> {
  await db.transaction('rw', db.documents, db.snapshots, async () => {
    await db.snapshots.where('documentId').equals(id).delete();
    await db.documents.delete(id);
  });
}

/**
 * Menyimpan snapshot lokal baru dan memangkas snapshot terlama
 * jika jumlahnya melebihi MAX_SNAPSHOTS_PER_DOC (20).
 */
export async function createSnapshot(
  documentId: string,
  data: { title: string; contentHtml: string; wordCount: number },
  reason: DocumentSnapshot['reason']
): Promise<DocumentSnapshot> {
  const snapshot: DocumentSnapshot = {
    id: generateId(),
    documentId,
    title: data.title,
    contentHtml: data.contentHtml,
    wordCount: data.wordCount,
    reason,
    createdAt: new Date().toISOString(),
  };

  await db.transaction('rw', db.snapshots, async () => {
    await db.snapshots.add(snapshot);
    const all = await db.snapshots
      .where('documentId')
      .equals(documentId)
      .sortBy('createdAt');
    if (all.length > MAX_SNAPSHOTS_PER_DOC) {
      const toRemove = all.slice(0, all.length - MAX_SNAPSHOTS_PER_DOC).map((s) => s.id);
      await db.snapshots.bulkDelete(toRemove);
    }
  });

  return snapshot;
}

export async function restoreSnapshot(snapshot: DocumentSnapshot): Promise<WritingDocument | null> {
  const current = await db.documents.get(snapshot.documentId);
  if (!current) return null;

  // Simpan kondisi saat ini sebagai pre_restore agar tidak pernah ada data yang hilang
  await createSnapshot(
    current.id,
    {
      title: current.title,
      contentHtml: current.contentHtml,
      wordCount: current.wordCount,
    },
    'pre_restore'
  );

  const contentText = extractPlainTextFromHtml(snapshot.contentHtml);
  const wordCount = countWords(contentText);

  await db.documents.update(current.id, {
    title: snapshot.title,
    contentHtml: snapshot.contentHtml,
    contentText,
    wordCount,
    updatedAt: new Date().toISOString(),
  });

  return (await db.documents.get(current.id)) ?? null;
}

function computeWritingGoalMet(
  settings: AppSettings,
  wordsAdded: number,
  activeMinutes: number,
  didWrite: boolean
): boolean {
  if (settings.writingGoalMode === 'any_edit') return didWrite;
  if (settings.writingGoalMode === 'minutes') {
    return activeMinutes >= settings.writingGoalMinutes;
  }
  return wordsAdded >= settings.writingGoalWords;
}

/**
 * Menambahkan delta kata positif hari ini ke tabel dailyActivities
 * (tidak pernah mengurangi progres ketika pengguna memotong/merevisi teks).
 */
export async function recordDailyWordsDelta(positiveDelta: number): Promise<DailyActivity | null> {
  if (positiveDelta <= 0) return null;

  const settings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const dateKey = getDateKey(new Date(), settings.dayCutoffHour);

  return db.transaction('rw', db.dailyActivities, async () => {
    const existing = await db.dailyActivities.get(dateKey);
    const wordsAdded = (existing?.wordsAdded ?? 0) + positiveDelta;
    const activeMinutes = existing?.activeMinutes ?? 0;
    const pagesRead = existing?.pagesRead ?? 0;

    const updated: DailyActivity = {
      dateKey,
      wordsAdded,
      activeMinutes,
      didWrite: true,
      pagesRead,
      writingGoalMet: computeWritingGoalMet(settings, wordsAdded, activeMinutes, true),
      readingGoalMet: pagesRead >= settings.readingGoalPages,
    };

    await db.dailyActivities.put(updated);
    return updated;
  });
}

/**
 * Menandai bahwa pengguna melakukan aktivitas menulis hari ini
 * (berguna untuk mode target ringan `any_edit` saat revisi tanpa menambah kata).
 */
export async function recordDailyWriteTouch(): Promise<DailyActivity> {
  const settings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const dateKey = getDateKey(new Date(), settings.dayCutoffHour);

  return db.transaction('rw', db.dailyActivities, async () => {
    const existing = await db.dailyActivities.get(dateKey);
    const wordsAdded = existing?.wordsAdded ?? 0;
    const activeMinutes = existing?.activeMinutes ?? 0;
    const pagesRead = existing?.pagesRead ?? 0;

    const updated: DailyActivity = {
      dateKey,
      wordsAdded,
      activeMinutes,
      didWrite: true,
      pagesRead,
      writingGoalMet: computeWritingGoalMet(settings, wordsAdded, activeMinutes, true),
      readingGoalMet: pagesRead >= settings.readingGoalPages,
    };

    await db.dailyActivities.put(updated);
    return updated;
  });
}

/**
 * Menambahkan menit aktif menulis hari ini (dipanggil setiap 1 menit editing aktif).
 */
export async function recordDailyActiveMinutes(minutesToAdd: number = 1): Promise<DailyActivity | null> {
  if (minutesToAdd <= 0) return null;

  const settings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const dateKey = getDateKey(new Date(), settings.dayCutoffHour);

  return db.transaction('rw', db.dailyActivities, async () => {
    const existing = await db.dailyActivities.get(dateKey);
    const wordsAdded = existing?.wordsAdded ?? 0;
    const activeMinutes = (existing?.activeMinutes ?? 0) + minutesToAdd;
    const pagesRead = existing?.pagesRead ?? 0;

    const updated: DailyActivity = {
      dateKey,
      wordsAdded,
      activeMinutes,
      didWrite: true,
      pagesRead,
      writingGoalMet: computeWritingGoalMet(settings, wordsAdded, activeMinutes, true),
      readingGoalMet: pagesRead >= settings.readingGoalPages,
    };

    await db.dailyActivities.put(updated);
    return updated;
  });
}

export async function getTodayWordsAdded(): Promise<number> {
  const settings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const dateKey = getDateKey(new Date(), settings.dayCutoffHour);
  const activity = await db.dailyActivities.get(dateKey);
  return activity?.wordsAdded ?? 0;
}

/**
 * Memperbarui AppSettings dan menghitung ulang status target harian hari ini
 * agar perubahan target langsung tercermin reaktif di RhythmView.
 */
export async function updateAppSettings(
  patch: Partial<Omit<AppSettings, 'id'>>
): Promise<AppSettings> {
  return db.transaction('rw', db.settings, db.dailyActivities, async () => {
    const current = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
    const next: AppSettings = {
      ...current,
      ...patch,
      id: 'singleton',
    };
    await db.settings.put(next);

    const todayKey = getDateKey(new Date(), next.dayCutoffHour);
    const todayActivity = await db.dailyActivities.get(todayKey);
    if (todayActivity) {
      await db.dailyActivities.put({
        ...todayActivity,
        writingGoalMet: computeWritingGoalMet(
          next,
          todayActivity.wordsAdded,
          todayActivity.activeMinutes,
          todayActivity.didWrite
        ),
        readingGoalMet: todayActivity.pagesRead >= next.readingGoalPages,
      });
    }

    return next;
  });
}

/* ============================================================
 * Books & Reading Logs (Phase 3)
 * ============================================================ */

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function createBook(input: {
  title: string;
  author: string;
  totalPages: number;
  currentPage?: number;
  status?: BookStatus;
}): Promise<Book> {
  const now = new Date().toISOString();
  const totalPages = Math.max(1, Math.floor(input.totalPages || 1));
  const currentPage = Math.max(0, Math.min(totalPages, Math.floor(input.currentPage ?? 0)));
  let status: BookStatus = input.status ?? (currentPage > 0 ? 'reading' : 'queue');
  if (currentPage >= totalPages) {
    status = 'finished';
  }

  const book: Book = {
    id: generateId(),
    title: input.title.trim(),
    author: input.author.trim(),
    totalPages,
    currentPage,
    status,
    startedAt: status === 'reading' || status === 'finished' ? now : undefined,
    finishedAt: status === 'finished' ? now : undefined,
    createdAt: now,
    updatedAt: now,
  };

  await db.books.add(book);
  return book;
}

export async function updateBook(
  id: string,
  patch: Partial<Pick<Book, 'title' | 'author' | 'totalPages' | 'currentPage' | 'status'>>
): Promise<Book | null> {
  const existing = await db.books.get(id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const totalPages = Math.max(1, Math.floor(patch.totalPages ?? existing.totalPages));
  const rawPage = Math.floor(patch.currentPage ?? existing.currentPage);
  const currentPage = Math.max(0, Math.min(totalPages, rawPage));

  let status: BookStatus = patch.status ?? existing.status;
  if (currentPage >= totalPages) {
    status = 'finished';
  } else if (status === 'finished' && currentPage < totalPages && patch.status === undefined) {
    status = 'reading';
  }

  const updated: Book = {
    ...existing,
    ...patch,
    title: (patch.title ?? existing.title).trim(),
    author: (patch.author ?? existing.author).trim(),
    totalPages,
    currentPage,
    status,
    startedAt:
      existing.startedAt ??
      (status === 'reading' || status === 'finished' ? now : undefined),
    finishedAt: status === 'finished' ? (existing.finishedAt ?? now) : undefined,
    updatedAt: now,
  };

  await db.books.put(updated);
  return updated;
}

export async function deleteBookAndLogs(id: string): Promise<void> {
  await db.transaction('rw', db.books, db.readingLogs, async () => {
    await db.readingLogs.where('bookId').equals(id).delete();
    await db.books.delete(id);
  });
}

/**
 * Mencatat progres membaca (+N halaman, edit halaman manual, dan/atau kutipan)
 * sekaligus memperbarui `DailyActivity` secara reaktif sesuai `dayCutoffHour`.
 */
export async function logReadingSession(input: {
  bookId: string;
  deltaPages?: number;
  targetPage?: number;
  quote?: string;
  note?: string;
}): Promise<{ book: Book; log: ReadingLog; pagesDelta: number } | null> {
  const settings = (await db.settings.get('singleton')) ?? DEFAULT_SETTINGS;
  const dateKey = getDateKey(new Date(), settings.dayCutoffHour);
  const now = new Date().toISOString();

  return db.transaction('rw', db.books, db.readingLogs, db.dailyActivities, async () => {
    const book = await db.books.get(input.bookId);
    if (!book) return null;

    const rawNextPage =
      input.targetPage !== undefined
        ? Math.floor(input.targetPage)
        : book.currentPage + Math.floor(input.deltaPages ?? 0);

    const nextPage = Math.max(0, Math.min(book.totalPages, rawNextPage));
    const pagesDelta = Math.max(0, nextPage - book.currentPage);

    let nextStatus: BookStatus = book.status;
    if (nextPage >= book.totalPages) {
      nextStatus = 'finished';
    } else if (nextPage > 0 && book.status === 'queue') {
      nextStatus = 'reading';
    }

    const updatedBook: Book = {
      ...book,
      currentPage: nextPage,
      status: nextStatus,
      startedAt:
        book.startedAt ?? (nextStatus === 'reading' || nextStatus === 'finished' ? now : undefined),
      finishedAt: nextStatus === 'finished' ? (book.finishedAt ?? now) : undefined,
      updatedAt: now,
    };

    await db.books.put(updatedBook);

    const trimmedQuote = input.quote?.trim() || undefined;
    const trimmedNote = input.note?.trim() || undefined;

    const log: ReadingLog = {
      id: generateId(),
      bookId: book.id,
      dateKey,
      pagesRead: pagesDelta,
      endPage: nextPage,
      quote: trimmedQuote,
      note: trimmedNote,
      createdAt: now,
    };

    await db.readingLogs.add(log);

    if (pagesDelta > 0) {
      const existing = await db.dailyActivities.get(dateKey);
      const wordsAdded = existing?.wordsAdded ?? 0;
      const activeMinutes = existing?.activeMinutes ?? 0;
      const didWrite = existing?.didWrite ?? false;
      const pagesRead = (existing?.pagesRead ?? 0) + pagesDelta;

      const activity: DailyActivity = {
        dateKey,
        wordsAdded,
        activeMinutes,
        didWrite,
        pagesRead,
        writingGoalMet: computeWritingGoalMet(settings, wordsAdded, activeMinutes, didWrite),
        readingGoalMet: pagesRead >= settings.readingGoalPages,
      };
      await db.dailyActivities.put(activity);
    }

    return { book: updatedBook, log, pagesDelta };
  });
}

export async function deleteReadingLog(id: string): Promise<void> {
  await db.readingLogs.delete(id);
}

/**
 * Membuat draf baru di Writing Studio dari kutipan buku lengkap dengan
 * blockquote dan atribusi judul buku serta penulis.
 */
export async function createDraftFromQuote(input: {
  book: Pick<Book, 'title' | 'author'>;
  quote: string;
  note?: string;
}): Promise<WritingDocument> {
  const quoteLines = input.quote
    .trim()
    .split(/\r?\n/)
    .map((line) => escapeHtmlText(line.trim()))
    .filter(Boolean);

  const blockquoteHtml = `<blockquote><p>${quoteLines.join('<br>')}</p></blockquote>`;
  const authorPart = input.book.author.trim()
    ? `, ${escapeHtmlText(input.book.author.trim())}`
    : '';
  const attributionHtml = `<p>— <em>${escapeHtmlText(input.book.title.trim())}</em>${authorPart}</p>`;

  const noteHtml = input.note?.trim()
    ? `<p>${escapeHtmlText(input.note.trim())}</p>`
    : '<p></p>';

  const contentHtml = [blockquoteHtml, attributionHtml, noteHtml].join('');
  const shortTitle = input.book.title.trim()
    ? `Catatan dari ${input.book.title.trim()}`
    : 'Catatan Bacaan';

  return createDocument({
    title: shortTitle,
    subtitle: input.book.author.trim() ? `Kutipan · ${input.book.author.trim()}` : '',
    type: 'essay',
    status: 'idea',
    tags: ['kutipan', 'bacaan'],
    contentHtml,
  });
}
