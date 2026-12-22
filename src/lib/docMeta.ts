import type { DocStatus, DocType } from '@/types';

export const DOC_TYPE_OPTIONS: { value: DocType; label: string; shortLabel: string; hint: string }[] = [
  {
    value: 'essay',
    label: 'Esai',
    shortLabel: 'Esai',
    hint: 'Enter paragraf baru · Tab indentasi',
  },
  {
    value: 'poem',
    label: 'Puisi',
    shortLabel: 'Puisi',
    hint: 'Enter baris rapat · Enter 2× bait baru',
  },
  {
    value: 'prose_poem',
    label: 'Prosa Puisi',
    shortLabel: 'Prosa Puisi',
    hint: 'Paragraf puitis · Tab indentasi',
  },
  {
    value: 'lyrics',
    label: 'Lirik',
    shortLabel: 'Lirik',
    hint: 'Enter baris rapat · Enter 2× bait baru',
  },
];

export const DOC_STATUS_OPTIONS: { value: DocStatus; label: string }[] = [
  { value: 'idea', label: 'Ide' },
  { value: 'draft', label: 'Draf' },
  { value: 'revision', label: 'Revisi' },
  { value: 'ready', label: 'Siap Substack' },
  { value: 'published', label: 'Terbit' },
];

export function getDocTypeLabel(type: DocType): string {
  return DOC_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? type;
}

export function getDocStatusLabel(status: DocStatus): string {
  return DOC_STATUS_OPTIONS.find((o) => o.value === status)?.label ?? status;
}

export function isVerseType(type: DocType): boolean {
  return type === 'poem' || type === 'lyrics';
}

export function formatRelativeTime(isoDate: string): string {
  const date = new Date(isoDate);
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return 'Baru saja';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} mnt lalu`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} jam lalu`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay < 7) return `${diffDay} hr lalu`;

  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
  }).format(date);
}
