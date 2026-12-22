import { BookOpen, Flame, PenLine, Settings, type LucideIcon } from 'lucide-react';
import type { NavTab } from '@/types';

export interface NavItem {
  id: NavTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'write',
    label: 'Tulis',
    shortLabel: 'Tulis',
    icon: PenLine,
    description: 'Studio menulis & vault draf',
  },
  {
    id: 'reading',
    label: 'Bacaan',
    shortLabel: 'Bacaan',
    icon: BookOpen,
    description: 'Tracker buku & kutipan malam',
  },
  {
    id: 'rhythm',
    label: 'Ritme',
    shortLabel: 'Ritme',
    icon: Flame,
    description: 'Target harian & konsistensi',
  },
  {
    id: 'settings',
    label: 'Pengaturan',
    shortLabel: 'Setelan',
    icon: Settings,
    description: 'Tema, cutoff hari & backup lokal',
  },
];
