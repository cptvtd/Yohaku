import JSZip from 'jszip';
import { db, DEFAULT_SETTINGS } from '@/db';
import { countWords, createDocument, extractPlainTextFromHtml } from '@/db/repositories';
import { buildMarkdownWithFrontmatter, slugifyFilename } from '@/lib/export';
import type {
  AppSettings,
  Book,
  DailyActivity,
  DocStatus,
  DocType,
  DocumentSnapshot,
  ReadingLog,
  WritingDocument,
} from '@/types';

export interface YohakuBackupPayload {
  app: 'yohaku';
  schemaVersion: number;
  exportedAt: string;
  data: {
    documents: WritingDocument[];
    snapshots: DocumentSnapshot[];
    books: Book[];
    readingLogs: ReadingLog[];
    dailyActivities: DailyActivity[];
    settings: AppSettings[];
  };
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function formatBackupStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Mengekspor seluruh isi database Dexie sebagai satu file .json.
 */
export async function exportDatabaseAsJson(): Promise<{
  filename: string;
  exportedAt: string;
  counts: { documents: number; snapshots: number; books: number; readingLogs: number };
}> {
  const exportedAt = new Date().toISOString();
  const [documents, snapshots, books, readingLogs, dailyActivities, settings] = await Promise.all([
    db.documents.toArray(),
    db.snapshots.toArray(),
    db.books.toArray(),
    db.readingLogs.toArray(),
    db.dailyActivities.toArray(),
    db.settings.toArray(),
  ]);

  const payload: YohakuBackupPayload = {
    app: 'yohaku',
    schemaVersion: 1,
    exportedAt,
    data: {
      documents,
      snapshots,
      books,
      readingLogs,
      dailyActivities,
      settings: settings.length > 0 ? settings : [DEFAULT_SETTINGS],
    },
  };

  const filename = `yohaku-backup-${formatBackupStamp()}.json`;
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerDownload(blob, filename);

  await db.settings.update('singleton', { lastBackupAt: exportedAt });

  return {
    filename,
    exportedAt,
    counts: {
      documents: documents.length,
      snapshots: snapshots.length,
      books: books.length,
      readingLogs: readingLogs.length,
    },
  };
}

/**
 * Mengekspor seluruh dokumen menjadi arsip .zip berisi file .md ber-YAML frontmatter.
 */
export async function exportAllMarkdownAsZip(): Promise<{ filename: string; count: number }> {
  const documents = await db.documents.toArray();
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const doc of documents) {
    const baseName = slugifyFilename(doc.title).replace(/\.md$/, '');
    const seen = usedNames.get(baseName) ?? 0;
    usedNames.set(baseName, seen + 1);
    const entryName = seen === 0 ? `${baseName}.md` : `${baseName}-${seen + 1}.md`;
    zip.file(entryName, buildMarkdownWithFrontmatter(doc));
  }

  const filename = `yohaku-tulisan-${formatBackupStamp()}.zip`;
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, filename);

  return { filename, count: documents.length };
}

/**
 * Memvalidasi dan mengurai teks file backup .json.
 */
export function parseBackupJson(rawText: string): YohakuBackupPayload {
  const parsed = JSON.parse(rawText) as Partial<YohakuBackupPayload>;

  if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object') {
    throw new Error('Format file JSON tidak dikenali sebagai backup Yohaku.');
  }

  const { documents, snapshots, books, readingLogs, dailyActivities, settings } = parsed.data;
  if (
    !Array.isArray(documents) ||
    !Array.isArray(snapshots) ||
    !Array.isArray(books) ||
    !Array.isArray(readingLogs) ||
    !Array.isArray(dailyActivities)
  ) {
    throw new Error('Struktur data backup tidak lengkap (beberapa tabel hilang).');
  }

  return {
    app: 'yohaku',
    schemaVersion: typeof parsed.schemaVersion === 'number' ? parsed.schemaVersion : 1,
    exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
    data: {
      documents,
      snapshots,
      books,
      readingLogs,
      dailyActivities,
      settings: Array.isArray(settings) ? settings : [],
    },
  };
}

/**
 * Memulihkan backup .json dengan mode `merge` (gabung) atau `replace` (ganti total).
 */
export async function importBackupJson(
  payload: YohakuBackupPayload,
  mode: 'merge' | 'replace'
): Promise<AppSettings> {
  return db.transaction(
    'rw',
    [db.documents, db.snapshots, db.books, db.readingLogs, db.dailyActivities, db.settings],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.documents.clear(),
          db.snapshots.clear(),
          db.books.clear(),
          db.readingLogs.clear(),
          db.dailyActivities.clear(),
          db.settings.clear(),
        ]);
      }

      if (payload.data.documents.length > 0) {
        await db.documents.bulkPut(payload.data.documents);
      }
      if (payload.data.snapshots.length > 0) {
        await db.snapshots.bulkPut(payload.data.snapshots);
      }
      if (payload.data.books.length > 0) {
        await db.books.bulkPut(payload.data.books);
      }
      if (payload.data.readingLogs.length > 0) {
        await db.readingLogs.bulkPut(payload.data.readingLogs);
      }
      if (payload.data.dailyActivities.length > 0) {
        await db.dailyActivities.bulkPut(payload.data.dailyActivities);
      }

      const incomingSettings = payload.data.settings.find((s) => s.id === 'singleton');
      if (mode === 'replace') {
        const next = incomingSettings ? { ...DEFAULT_SETTINGS, ...incomingSettings, id: 'singleton' as const } : DEFAULT_SETTINGS;
        await db.settings.put(next);
        return next;
      }

      const existing = await db.settings.get('singleton');
      if (!existing && incomingSettings) {
        const next = { ...DEFAULT_SETTINGS, ...incomingSettings, id: 'singleton' as const };
        await db.settings.put(next);
        return next;
      }

      return existing ?? DEFAULT_SETTINGS;
    }
  );
}

/* ============================================================
 * Single Markdown (.md) import with simple YAML frontmatter
 * ============================================================ */

const VALID_DOC_TYPES = new Set<DocType>(['essay', 'poem', 'prose_poem', 'lyrics']);
const VALID_DOC_STATUS = new Set<DocStatus>(['idea', 'draft', 'revision', 'ready', 'published']);

function unquoteYaml(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\');
  }
  return trimmed;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInlineMarkdown(line: string): string {
  let escaped = escapeHtml(line);
  // Bold (**text**) then Italic (*text* or _text_)
  escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/\*(.+?)\*/g, '<em>$1</em>');
  escaped = escaped.replace(/_(.+?)_/g, '<em>$1</em>');
  return escaped;
}

export function markdownBodyToHtml(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n').trim();
  if (!normalized) return '<p></p>';

  const blocks = normalized.split(/\n{2,}/);
  const htmlParts: string[] = [];

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    if (/^---+$/.test(trimmed)) {
      htmlParts.push('<hr>');
      continue;
    }

    if (trimmed.startsWith('### ')) {
      htmlParts.push(`<h3>${formatInlineMarkdown(trimmed.slice(4))}</h3>`);
      continue;
    }

    if (trimmed.startsWith('## ')) {
      htmlParts.push(`<h2>${formatInlineMarkdown(trimmed.slice(3))}</h2>`);
      continue;
    }

    if (trimmed.startsWith('# ')) {
      htmlParts.push(`<h2>${formatInlineMarkdown(trimmed.slice(2))}</h2>`);
      continue;
    }

    const lines = trimmed.split('\n');
    if (lines.every((l) => l.trim().startsWith('>'))) {
      const inner = lines
        .map((l) => formatInlineMarkdown(l.replace(/^\s*>\s?/, '')))
        .join('<br>');
      htmlParts.push(`<blockquote><p>${inner}</p></blockquote>`);
      continue;
    }

    if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
      const items = lines
        .map((l) => `<li>${formatInlineMarkdown(l.trim().replace(/^[-*]\s+/, ''))}</li>`)
        .join('');
      htmlParts.push(`<ul>${items}</ul>`);
      continue;
    }

    const pInner = lines
      .map((l) => formatInlineMarkdown(l.replace(/\s{2}$/, '')))
      .join('<br>');
    htmlParts.push(`<p>${pInner}</p>`);
  }

  return htmlParts.join('') || '<p></p>';
}

export function parseMarkdownFile(
  rawText: string,
  filename: string
): {
  title: string;
  subtitle: string;
  type: DocType;
  status: DocStatus;
  tags: string[];
  contentHtml: string;
} {
  const normalized = rawText.replace(/\r\n/g, '\n');
  let frontmatterBlock = '';
  let body = normalized;

  if (normalized.startsWith('---\n')) {
    const endIdx = normalized.indexOf('\n---\n', 4);
    if (endIdx !== -1) {
      frontmatterBlock = normalized.slice(4, endIdx);
      body = normalized.slice(endIdx + 5);
    }
  }

  const meta: Record<string, string> = {};
  if (frontmatterBlock) {
    for (const line of frontmatterBlock.split('\n')) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).trim();
      const val = line.slice(colonIdx + 1).trim();
      if (key) meta[key] = val;
    }
  }

  let tags: string[] = [];
  if (meta.tags) {
    const rawTags = meta.tags.trim();
    if (rawTags.startsWith('[') && rawTags.endsWith(']')) {
      tags = rawTags
        .slice(1, -1)
        .split(',')
        .map((t) => unquoteYaml(t).trim().toLowerCase())
        .filter(Boolean);
    } else {
      tags = rawTags
        .split(',')
        .map((t) => unquoteYaml(t).trim().toLowerCase())
        .filter(Boolean);
    }
  }

  const fallbackTitle = filename.replace(/\.md$/i, '').replace(/[-_]+/g, ' ').trim();
  const title = meta.title ? unquoteYaml(meta.title) : fallbackTitle || 'Impor Markdown';
  const subtitle = meta.subtitle ? unquoteYaml(meta.subtitle) : '';
  const typeCandidate = meta.type ? (unquoteYaml(meta.type) as DocType) : 'essay';
  const statusCandidate = meta.status ? (unquoteYaml(meta.status) as DocStatus) : 'draft';

  const contentHtml = markdownBodyToHtml(body);

  return {
    title,
    subtitle,
    type: VALID_DOC_TYPES.has(typeCandidate) ? typeCandidate : 'essay',
    status: VALID_DOC_STATUS.has(statusCandidate) ? statusCandidate : 'draft',
    tags,
    contentHtml,
  };
}

export async function importMarkdownFile(file: File): Promise<WritingDocument> {
  const raw = await file.text();
  const parsed = parseMarkdownFile(raw, file.name);
  const created = await createDocument({
    title: parsed.title,
    subtitle: parsed.subtitle,
    type: parsed.type,
    status: parsed.status,
    tags: parsed.tags,
    contentHtml: parsed.contentHtml,
  });

  // Pastikan wordCount dan contentText akurat bila body diimpor di browser
  const contentText = extractPlainTextFromHtml(parsed.contentHtml);
  await db.documents.update(created.id, {
    contentText,
    wordCount: countWords(contentText),
  });

  return (await db.documents.get(created.id)) ?? created;
}
