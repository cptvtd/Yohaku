export type DocType = 'essay' | 'poem' | 'prose_poem' | 'lyrics';
export type DocStatus = 'idea' | 'draft' | 'revision' | 'ready' | 'published';
export type ThemeMode = 'warm' | 'sumi' | 'system';
export type WritingGoalMode = 'words' | 'minutes' | 'any_edit';
export type BookStatus = 'queue' | 'reading' | 'finished';
export type NavTab = 'write' | 'reading' | 'rhythm' | 'settings';

export interface WritingDocument {
  id: string;
  title: string;
  subtitle: string;
  type: DocType;
  status: DocStatus;
  tags: string[];
  contentHtml: string;
  contentText: string;
  wordCount: number;
  useParagraphIndent: boolean;
  showSyllables: boolean;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  archived: boolean;
}

export interface DocumentSnapshot {
  id: string;
  documentId: string;
  title: string;
  contentHtml: string;
  wordCount: number;
  reason: 'auto' | 'manual' | 'pre_restore';
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  status: BookStatus;
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReadingLog {
  id: string;
  bookId: string;
  dateKey: string;
  pagesRead: number;
  endPage: number;
  quote?: string;
  note?: string;
  createdAt: string;
}

export interface DailyActivity {
  dateKey: string;
  wordsAdded: number;
  activeMinutes: number;
  didWrite: boolean;
  pagesRead: number;
  writingGoalMet: boolean;
  readingGoalMet: boolean;
}

export interface AppSettings {
  id: 'singleton';
  theme: ThemeMode;
  dayCutoffHour: number;
  writingGoalMode: WritingGoalMode;
  writingGoalWords: number;
  writingGoalMinutes: number;
  readingGoalPages: number;
  typewriterMode: boolean;
  editorFontSize: 'sm' | 'md' | 'lg';
  lastBackupAt?: string;
}
