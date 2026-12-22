import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlignCenter,
  BookOpen,
  CalendarClock,
  ChevronRight,
  Cloud,
  Database,
  Download,
  FileArchive,
  FileUp,
  Monitor,
  Moon,
  Sun,
  Target,
  Type,
  Upload,
} from 'lucide-react';
import { db, DEFAULT_SETTINGS } from '@/db';
import { updateAppSettings } from '@/db/repositories';
import { getDateKey, normalizeCutoffHour } from '@/lib/dateKey';
import {
  exportAllMarkdownAsZip,
  exportDatabaseAsJson,
  importBackupJson,
  importMarkdownFile,
  parseBackupJson,
  type YohakuBackupPayload,
} from '@/lib/portability';
import { useUIStore } from '@/store/uiStore';
import type { AppSettings, ThemeMode, WritingGoalMode } from '@/types';
import { ImportJsonModal } from './ImportJsonModal';

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'warm', label: 'Washi', icon: Sun },
  { value: 'sumi', label: 'Sumi', icon: Moon },
  { value: 'system', label: 'Sistem', icon: Monitor },
];

const FONT_SIZE_OPTIONS: { value: AppSettings['editorFontSize']; label: string }[] = [
  { value: 'sm', label: 'Kecil' },
  { value: 'md', label: 'Normal' },
  { value: 'lg', label: 'Besar' },
];

const GOAL_MODE_OPTIONS: { value: WritingGoalMode; label: string }[] = [
  { value: 'words', label: 'Kata' },
  { value: 'minutes', label: 'Menit' },
  { value: 'any_edit', label: 'Ringan' },
];

export function SettingsView() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveDocumentId = useUIStore((s) => s.setActiveDocumentId);
  const showToast = useUIStore((s) => s.showToast);

  const settings = useLiveQuery(() => db.settings.get('singleton'), []) ?? DEFAULT_SETTINGS;
  const docCount = useLiveQuery(() => db.documents.count(), []) ?? 0;
  const bookCount = useLiveQuery(() => db.books.count(), []) ?? 0;

  const jsonInputRef = useRef<HTMLInputElement>(null);
  const mdInputRef = useRef<HTMLInputElement>(null);

  const [pendingImport, setPendingImport] = useState<{
    payload: YohakuBackupPayload;
    filename: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [showGistPreview, setShowGistPreview] = useState(false);

  const activeDateKey = getDateKey(new Date(), settings.dayCutoffHour);

  const handleThemeChange = (next: ThemeMode) => {
    setTheme(next);
    void updateAppSettings({ theme: next });
  };

  const handlePatchSettings = (patch: Partial<Omit<AppSettings, 'id'>>) => {
    void updateAppSettings(patch);
  };

  const handleExportJson = async () => {
    setBusyAction('export-json');
    try {
      const result = await exportDatabaseAsJson();
      showToast(`Backup JSON diunduh (${result.counts.documents} tulisan, ${result.counts.books} buku).`);
    } catch {
      showToast('Gagal mengekspor backup JSON.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportZip = async () => {
    setBusyAction('export-zip');
    try {
      const result = await exportAllMarkdownAsZip();
      showToast(`Arsip ZIP diunduh (${result.count} file .md).`);
    } catch {
      showToast('Gagal membuat arsip ZIP Markdown.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const payload = parseBackupJson(text);
      setPendingImport({ payload, filename: file.name });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'File backup JSON tidak valid.');
    }
  };

  const handleConfirmJsonImport = async (mode: 'merge' | 'replace') => {
    if (!pendingImport) return;
    const { payload } = pendingImport;
    setPendingImport(null);
    setBusyAction('import-json');
    try {
      const updatedSettings = await importBackupJson(payload, mode);
      setTheme(updatedSettings.theme);
      setActiveDocumentId(null);
      showToast(
        mode === 'replace'
          ? 'Database berhasil dipulihkan (Replace).'
          : 'Data backup berhasil digabungkan (Merge).'
      );
    } catch {
      showToast('Gagal mengimpor file backup JSON.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSelectMdFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusyAction('import-md');
    try {
      const created = await importMarkdownFile(file);
      setActiveDocumentId(created.id);
      setActiveTab('write');
      showToast(`Berhasil mengimpor "${created.title}".`);
    } catch {
      showToast('Gagal mengimpor file Markdown.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="space-y-7 pb-4">
      <header className="space-y-1">
        <h1 className="font-prose text-3xl md:text-4xl font-medium tracking-tight text-ink">
          Pengaturan
        </h1>
        <p className="text-xs sm:text-sm text-ink-secondary">
          Sesuaikan ruang tulis, ritme harian, dan salinan data lokalmu.
        </p>
      </header>

      {/* Group 1: Preferensi Penulis */}
      <div className="space-y-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-ink-tertiary px-1">
          Preferensi Penulis
        </h2>
        <div
          className="rounded-2xl bg-surface border border-border-subtle divide-y divide-border-subtle overflow-hidden"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          {/* Theme */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <Sun className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0" strokeWidth={1.5} />
              <div>
                <div className="text-sm font-medium text-ink">Tema Kertas</div>
                <div className="text-xs text-ink-secondary">
                  Palet Washi (terang), Sumi (malam), atau ikuti sistem.
                </div>
              </div>
            </div>
            <div className="inline-flex p-0.5 rounded-full bg-surface-muted border border-border-subtle/70 self-start sm:self-auto shrink-0">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleThemeChange(opt.value)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.6} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font size */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <Type className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0" strokeWidth={1.5} />
              <div>
                <div className="text-sm font-medium text-ink">Ukuran Font Editor</div>
                <div className="text-xs text-ink-secondary">
                  Berlaku pada teks prosa Newsreader di Writing Studio.
                </div>
              </div>
            </div>
            <div className="inline-flex p-0.5 rounded-full bg-surface-muted border border-border-subtle/70 self-start sm:self-auto shrink-0">
              {FONT_SIZE_OPTIONS.map((opt) => {
                const active = settings.editorFontSize === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handlePatchSettings({ editorFontSize: opt.value })}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-surface text-ink shadow-sm'
                        : 'text-ink-secondary hover:text-ink'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Typewriter Mode */}
          <div className="p-4 flex items-center justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <AlignCenter
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.5}
              />
              <div>
                <div className="text-sm font-medium text-ink">Typewriter Mode Default</div>
                <div className="text-xs text-ink-secondary">
                  Menjaga baris aktif tetap di sepertiga tengah layar saat mengetik.
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.typewriterMode}
              onClick={() => handlePatchSettings({ typewriterMode: !settings.typewriterMode })}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 cursor-pointer ${
                settings.typewriterMode ? 'bg-accent' : 'bg-border-strong'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                  settings.typewriterMode ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Group 2: Ritme & Target */}
      <div className="space-y-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-ink-tertiary px-1">
          Ritme & Target Harian
        </h2>
        <div
          className="rounded-2xl bg-surface border border-border-subtle divide-y divide-border-subtle overflow-hidden"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          {/* Writing Goal Mode & Value */}
          <div className="p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-start gap-3">
                <Target className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0" strokeWidth={1.5} />
                <div>
                  <div className="text-sm font-medium text-ink">Target Menulis Harian</div>
                  <div className="text-xs text-ink-secondary">
                    Pilih antara jumlah kata, durasi aktif, atau mode ringan.
                  </div>
                </div>
              </div>
              <div className="inline-flex p-0.5 rounded-full bg-surface-muted border border-border-subtle/70 self-start sm:self-auto shrink-0">
                {GOAL_MODE_OPTIONS.map((opt) => {
                  const active = settings.writingGoalMode === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handlePatchSettings({ writingGoalMode: opt.value })}
                      className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                        active
                          ? 'bg-surface text-ink shadow-sm'
                          : 'text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {settings.writingGoalMode === 'words' && (
              <div className="pl-7 flex items-center justify-between gap-3">
                <span className="text-xs text-ink-secondary">Target kata per hari</span>
                <div className="flex items-center gap-1.5">
                  {[100, 150, 300, 500].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePatchSettings({ writingGoalWords: preset })}
                      className={`hidden sm:inline-flex h-7 px-2.5 rounded-full font-mono-meta text-[11px] transition-colors cursor-pointer ${
                        settings.writingGoalWords === preset
                          ? 'bg-accent-soft text-accent-text font-medium'
                          : 'bg-surface-muted text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    step={10}
                    value={settings.writingGoalWords}
                    onChange={(e) => {
                      const val = Math.max(10, Math.floor(Number(e.target.value) || 150));
                      handlePatchSettings({ writingGoalWords: val });
                    }}
                    aria-label="Target kata harian"
                    className="w-20 h-8 px-2.5 text-center rounded-lg bg-canvas border border-border-subtle font-mono-meta text-xs text-ink focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {settings.writingGoalMode === 'minutes' && (
              <div className="pl-7 flex items-center justify-between gap-3">
                <span className="text-xs text-ink-secondary">Target durasi aktif (menit)</span>
                <div className="flex items-center gap-1.5">
                  {[5, 10, 15, 25].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handlePatchSettings({ writingGoalMinutes: preset })}
                      className={`hidden sm:inline-flex h-7 px-2.5 rounded-full font-mono-meta text-[11px] transition-colors cursor-pointer ${
                        settings.writingGoalMinutes === preset
                          ? 'bg-accent-soft text-accent-text font-medium'
                          : 'bg-surface-muted text-ink-secondary hover:text-ink'
                      }`}
                    >
                      {preset}m
                    </button>
                  ))}
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={settings.writingGoalMinutes}
                    onChange={(e) => {
                      const val = Math.max(1, Math.floor(Number(e.target.value) || 10));
                      handlePatchSettings({ writingGoalMinutes: val });
                    }}
                    aria-label="Target menit harian"
                    className="w-20 h-8 px-2.5 text-center rounded-lg bg-canvas border border-border-subtle font-mono-meta text-xs text-ink focus:outline-none focus:border-accent"
                  />
                </div>
              </div>
            )}

            {settings.writingGoalMode === 'any_edit' && (
              <p className="pl-7 text-xs text-ink-tertiary">
                Mode ringan tercapai cukup dengan menulis minimal 1 baris, bait, atau revisi
                kecil setiap hari.
              </p>
            )}
          </div>

          {/* Reading Goal Pages */}
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <BookOpen
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.5}
              />
              <div>
                <div className="text-sm font-medium text-ink">Target Bacaan Harian</div>
                <div className="text-xs text-ink-secondary">
                  Rekomendasi ritme malam: 1–3 halaman sebelum tidur.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handlePatchSettings({ readingGoalPages: n })}
                  className={`h-8 w-8 rounded-full font-mono-meta text-xs font-medium transition-colors cursor-pointer ${
                    settings.readingGoalPages === n
                      ? 'bg-accent text-[#1C1B18]'
                      : 'bg-surface-muted text-ink-secondary hover:text-ink'
                  }`}
                >
                  {n}
                </button>
              ))}
              <input
                type="number"
                min={1}
                max={200}
                value={settings.readingGoalPages}
                onChange={(e) => {
                  const val = Math.max(1, Math.floor(Number(e.target.value) || 2));
                  handlePatchSettings({ readingGoalPages: val });
                }}
                aria-label="Target halaman bacaan harian"
                className="w-16 h-8 px-2 text-center rounded-lg bg-canvas border border-border-subtle font-mono-meta text-xs text-ink focus:outline-none focus:border-accent"
              />
            </div>
          </div>

          {/* dayCutoffHour */}
          <div className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <CalendarClock
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.5}
              />
              <div>
                <div className="text-sm font-medium text-ink">Batas Pergantian Hari</div>
                <div className="text-xs text-ink-secondary">
                  Aktivitas sebelum jam ini masuk ke hari sebelumnya (aktif:{' '}
                  <span className="font-mono-meta text-ink">{activeDateKey}</span>).
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Jam cutoff pergantian hari"
                value={settings.dayCutoffHour}
                onChange={(e) =>
                  handlePatchSettings({ dayCutoffHour: normalizeCutoffHour(Number(e.target.value)) })
                }
                className="h-8 px-3 rounded-lg bg-canvas border border-border-subtle font-mono-meta text-xs text-ink focus:outline-none focus:border-accent cursor-pointer"
              >
                {Array.from({ length: 13 }, (_, hour) => (
                  <option key={hour} value={hour}>
                    {String(hour).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* Group 3: Data & Backup (Tanpa Server) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-medium uppercase tracking-wider text-ink-tertiary">
            Data & Backup (Tanpa Server)
          </h2>
          <span className="font-mono-meta text-[11px] text-ink-tertiary">
            {docCount} tulisan · {bookCount} buku
          </span>
        </div>

        <div
          className="rounded-2xl bg-surface border border-border-subtle divide-y divide-border-subtle overflow-hidden"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          {/* Export JSON */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportJson()}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Download
                className="w-4 h-4 mt-0.5 text-accent-text shrink-0"
                strokeWidth={1.6}
              />
              <div>
                <div className="text-sm font-medium text-ink">Export Backup Lengkap (.json)</div>
                <div className="text-xs text-ink-secondary">
                  Unduh seluruh tulisan, snapshot, buku, log bacaan, ritme, & setelan.
                  {settings.lastBackupAt && (
                    <span className="block mt-0.5 font-mono-meta text-[11px] text-ink-tertiary">
                      Backup terakhir:{' '}
                      {new Intl.DateTimeFormat('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(settings.lastBackupAt))}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-tertiary shrink-0" strokeWidth={1.6} />
          </button>

          {/* Export ZIP Markdown */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleExportZip()}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <FileArchive
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.6}
              />
              <div>
                <div className="text-sm font-medium text-ink">
                  Export Semua Tulisan (.zip Markdown)
                </div>
                <div className="text-xs text-ink-secondary">
                  Setiap dokumen disimpan sebagai file <code className="font-mono-meta">.md</code>{' '}
                  ber-YAML frontmatter.
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-tertiary shrink-0" strokeWidth={1.6} />
          </button>

          {/* Import JSON */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => jsonInputRef.current?.click()}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <Upload
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.6}
              />
              <div>
                <div className="text-sm font-medium text-ink">Import Backup (.json)</div>
                <div className="text-xs text-ink-secondary">
                  Pilih mode <em>Merge</em> atau <em>Replace</em> saat memulihkan data.
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-tertiary shrink-0" strokeWidth={1.6} />
          </button>

          {/* Import single .md */}
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => mdInputRef.current?.click()}
            className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-canvas/50 disabled:opacity-50 transition-colors cursor-pointer"
          >
            <div className="flex items-start gap-3 min-w-0">
              <FileUp
                className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                strokeWidth={1.6}
              />
              <div>
                <div className="text-sm font-medium text-ink">Import Dokumen Satuan (.md)</div>
                <div className="text-xs text-ink-secondary">
                  Membaca YAML frontmatter (bila ada) dan membukanya di Writing Studio.
                </div>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-ink-tertiary shrink-0" strokeWidth={1.6} />
          </button>
        </div>

        {/* Hidden file inputs */}
        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => void handleSelectJsonFile(e)}
        />
        <input
          ref={mdInputRef}
          type="file"
          accept=".md,text/markdown,text/plain"
          className="hidden"
          onChange={(e) => void handleSelectMdFile(e)}
        />
      </div>

      {/* Group 4: Cloud Sync (Fase 2 Placeholder) */}
      <div className="space-y-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-ink-tertiary px-1">
          Sinkronisasi Lintas Perangkat
        </h2>
        <div
          className="rounded-2xl bg-surface border border-border-subtle divide-y divide-border-subtle overflow-hidden"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <div className="p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <Database className="w-4 h-4 mt-0.5 text-accent-text shrink-0" strokeWidth={1.6} />
              <div>
                <div className="text-sm font-medium text-ink">100% Local-First</div>
                <div className="text-xs text-ink-secondary leading-relaxed">
                  Seluruh data tersimpan langsung di IndexedDB perangkat ini (
                  <code className="font-mono-meta">yohaku-db</code>) tanpa server pribadi dan
                  dapat bekerja penuh secara offline.
                </div>
              </div>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-accent-soft text-accent-text font-medium shrink-0">
              Aktif
            </span>
          </div>

          <div className="p-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowGistPreview((v) => !v)}
              className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-start gap-3 min-w-0">
                <Cloud
                  className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0"
                  strokeWidth={1.6}
                />
                <div>
                  <div className="text-sm font-medium text-ink">GitHub Private Gist Sync</div>
                  <div className="text-xs text-ink-secondary">
                    Cadangan opsional lintas HP, tablet, dan laptop via Personal Access Token.
                  </div>
                </div>
              </div>
              <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-surface-muted text-ink-tertiary font-medium shrink-0">
                Segera Hadir
              </span>
            </button>

            {showGistPreview && (
              <div className="pl-7 space-y-2.5 pt-1">
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <label className="block space-y-1 opacity-65">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      Personal Access Token (scope: gist)
                    </span>
                    <input
                      type="password"
                      disabled
                      placeholder="ghp_••••••••••••"
                      className="w-full h-9 px-3 rounded-xl bg-canvas border border-border-subtle font-mono-meta text-xs text-ink-tertiary"
                    />
                  </label>
                  <label className="block space-y-1 opacity-65">
                    <span className="text-[11px] font-medium text-ink-secondary">
                      Gist ID (opsional)
                    </span>
                    <input
                      type="text"
                      disabled
                      placeholder="Otomatis dibuat saat sync pertama"
                      className="w-full h-9 px-3 rounded-xl bg-canvas border border-border-subtle font-mono-meta text-xs text-ink-tertiary"
                    />
                  </label>
                </div>
                <p className="text-[11px] text-ink-tertiary leading-relaxed">
                  Interface <code className="font-mono-meta">SyncAdapter</code> sudah disiapkan di{' '}
                  <code className="font-mono-meta">src/lib/sync/adapter.ts</code> untuk
                  dihubungkan pada Fase 2.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {pendingImport && (
        <ImportJsonModal
          payload={pendingImport.payload}
          filename={pendingImport.filename}
          onCancel={() => setPendingImport(null)}
          onConfirm={handleConfirmJsonImport}
        />
      )}
    </section>
  );
}
