import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import CharacterCount from '@tiptap/extension-character-count';
import {
  AlignCenter,
  ArrowLeft,
  Bold,
  Heading2,
  Heading3,
  History,
  Indent,
  Italic,
  List,
  Maximize2,
  Minimize2,
  Minus,
  Pin,
  Quote,
  Tag,
  X,
} from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_SETTINGS } from '@/db';
import {
  countWords,
  createSnapshot,
  extractPlainTextFromHtml,
  getTodayWordsAdded,
  recordDailyActiveMinutes,
  recordDailyWordsDelta,
  recordDailyWriteTouch,
  restoreSnapshot,
  updateDocument,
} from '@/db/repositories';
import {
  DOC_STATUS_OPTIONS,
  DOC_TYPE_OPTIONS,
  isVerseType,
} from '@/lib/docMeta';
import { sanitizePastedHtml } from '@/lib/export';
import { analyzePoetryHtml } from '@/lib/syllables';
import { useUIStore } from '@/store/uiStore';
import type { DocStatus, DocType, DocumentSnapshot, WritingDocument } from '@/types';
import { EditorFooter, type SaveStatus } from './EditorFooter';
import { ContextualWritingBehavior, SyllableGuide } from './extensions';
import { SnapshotDrawer } from './SnapshotDrawer';
import { SubstackCopyMenu } from './SubstackCopyMenu';

interface WritingEditorProps {
  document: WritingDocument;
  onBackToVault: () => void;
}

const AUTO_SNAPSHOT_INTERVAL_MS = 10 * 60 * 1000;
const SAVE_DEBOUNCE_MS = 400;

export function WritingEditor({ document: initialDoc, onBackToVault }: WritingEditorProps) {
  const focusMode = useUIStore((s) => s.focusMode);
  const setFocusMode = useUIStore((s) => s.setFocusMode);
  const toggleFocusMode = useUIStore((s) => s.toggleFocusMode);
  const showToast = useUIStore((s) => s.showToast);

  const settings = useLiveQuery(() => db.settings.get('singleton'), []) ?? DEFAULT_SETTINGS;

  // Local editable state
  const [title, setTitle] = useState(initialDoc.title);
  const [subtitle, setSubtitle] = useState(initialDoc.subtitle);
  const [docType, setDocType] = useState<DocType>(initialDoc.type);
  const [status, setStatus] = useState<DocStatus>(initialDoc.status);
  const [tags, setTags] = useState<string[]>(initialDoc.tags);
  const [tagInput, setTagInput] = useState('');
  const [showTagInput, setShowTagInput] = useState(false);
  const [useParagraphIndent, setUseParagraphIndent] = useState(initialDoc.useParagraphIndent);
  const [showSyllables, setShowSyllables] = useState(initialDoc.showSyllables);
  const [pinned, setPinned] = useState(initialDoc.pinned);
  const [wordCount, setWordCount] = useState(initialDoc.wordCount);
  const [poetryStats, setPoetryStats] = useState(() =>
    isVerseType(initialDoc.type)
      ? analyzePoetryHtml(initialDoc.contentHtml)
      : { lineCount: 0, stanzaCount: 0, syllablesPerLine: [] }
  );
  const [todayWordsAdded, setTodayWordsAdded] = useState(0);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(initialDoc.updatedAt);
  const [snapshotOpen, setSnapshotOpen] = useState(false);
  const [forceShowSubtitle, setForceShowSubtitle] = useState(Boolean(initialDoc.subtitle));

  // Refs to prevent stale closures in TipTap extensions, debouncers & lifecycle hooks
  const docIdRef = useRef(initialDoc.id);
  const docTypeRef = useRef<DocType>(initialDoc.type);
  const showSyllablesRef = useRef(initialDoc.showSyllables);
  const typewriterRef = useRef(settings.typewriterMode);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const subtitleRef = useRef<HTMLTextAreaElement>(null);

  const latestDocRef = useRef<WritingDocument>({ ...initialDoc });
  const pendingSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDirtyRef = useRef(false);
  const sessionBaselineWordsRef = useRef(initialDoc.wordCount);
  const pendingWordDeltaRef = useRef(0);
  const hasChangesSinceSnapshotRef = useRef(false);
  const lastSnapshotAtRef = useRef(Date.now());
  const lastActiveEditAtRef = useRef<number | null>(null);
  const wroteTouchRecordedRef = useRef(false);

  // Sync refs with latest state
  docTypeRef.current = docType;
  showSyllablesRef.current = showSyllables;
  typewriterRef.current = settings.typewriterMode;

  useEffect(() => {
    void getTodayWordsAdded().then(setTodayWordsAdded);
  }, []);

  const autoResizeTextarea = useCallback((el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(() => {
    autoResizeTextarea(titleRef.current);
  }, [title, autoResizeTextarea]);

  useEffect(() => {
    autoResizeTextarea(subtitleRef.current);
  }, [subtitle, forceShowSubtitle, docType, autoResizeTextarea]);

  const flushPendingSave = useCallback(async () => {
    if (pendingSaveTimerRef.current) {
      clearTimeout(pendingSaveTimerRef.current);
      pendingSaveTimerRef.current = null;
    }

    if (!isDirtyRef.current && pendingWordDeltaRef.current <= 0) return;

    const current = latestDocRef.current;
    const deltaToCommit = pendingWordDeltaRef.current;
    isDirtyRef.current = false;
    pendingWordDeltaRef.current = 0;

    setSaveStatus('saving');
    try {
      await updateDocument(docIdRef.current, {
        title: current.title,
        subtitle: current.subtitle,
        type: current.type,
        status: current.status,
        tags: current.tags,
        contentHtml: current.contentHtml,
        contentText: current.contentText,
        wordCount: current.wordCount,
        useParagraphIndent: current.useParagraphIndent,
        showSyllables: current.showSyllables,
        pinned: current.pinned,
      });

      if (deltaToCommit > 0) {
        const activity = await recordDailyWordsDelta(deltaToCommit);
        if (activity) {
          setTodayWordsAdded(activity.wordsAdded);
        }
        wroteTouchRecordedRef.current = true;
      } else if (lastActiveEditAtRef.current !== null && !wroteTouchRecordedRef.current) {
        await recordDailyWriteTouch();
        wroteTouchRecordedRef.current = true;
      }

      const savedAt = new Date().toISOString();
      latestDocRef.current = { ...latestDocRef.current, updatedAt: savedAt };
      setLastSavedAt(savedAt);
      setSaveStatus('saved');
    } catch (error) {
      isDirtyRef.current = true;
      pendingWordDeltaRef.current += deltaToCommit;
      setSaveStatus('dirty');
      console.error('Gagal menyimpan dokumen:', error);
    }
  }, []);

  const scheduleSave = useCallback(() => {
    isDirtyRef.current = true;
    hasChangesSinceSnapshotRef.current = true;
    setSaveStatus('dirty');

    if (pendingSaveTimerRef.current) {
      clearTimeout(pendingSaveTimerRef.current);
    }
    pendingSaveTimerRef.current = setTimeout(() => {
      void flushPendingSave();
    }, SAVE_DEBOUNCE_MS);
  }, [flushPendingSave]);

  const handleToggleIndent = useCallback(() => {
    setUseParagraphIndent((prev) => {
      const next = !prev;
      latestDocRef.current = { ...latestDocRef.current, useParagraphIndent: next };
      scheduleSave();
      return next;
    });
  }, [scheduleSave]);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        hardBreak: { keepMarks: true },
      }),
      Placeholder.configure({
        placeholder: ({ node }) => {
          if (node.type.name === 'heading') return 'Subjudul…';
          const type = docTypeRef.current;
          if (type === 'poem') return 'Tulis larik pertamamu di sini…';
          if (type === 'lyrics') return 'Mulai bait atau reff…';
          return 'Mulai menulis dengan tenang…';
        },
      }),
      CharacterCount,
      ContextualWritingBehavior.configure({
        getDocType: () => docTypeRef.current,
        onToggleIndent: handleToggleIndent,
      }),
      SyllableGuide.configure({
        isEnabled: () => showSyllablesRef.current && isVerseType(docTypeRef.current),
      }),
    ],
    content: initialDoc.contentHtml || '<p></p>',
    editorProps: {
      transformPastedHTML: (html) => sanitizePastedHtml(html),
      attributes: {
        spellcheck: 'true',
        autocomplete: 'on',
      },
    },
    onUpdate: ({ editor: instance }) => {
      const html = instance.getHTML();
      const text = extractPlainTextFromHtml(html);
      const nextWordCount = countWords(text);

      // Perhitungan wordsAdded yang adil: hanya hitung selisih positif di atas watermark sesi
      if (nextWordCount > sessionBaselineWordsRef.current) {
        const delta = nextWordCount - sessionBaselineWordsRef.current;
        sessionBaselineWordsRef.current = nextWordCount;
        pendingWordDeltaRef.current += delta;
        setTodayWordsAdded((prev) => prev + delta);
      }

      latestDocRef.current = {
        ...latestDocRef.current,
        contentHtml: html,
        contentText: text,
        wordCount: nextWordCount,
      };
      setWordCount(nextWordCount);

      if (isVerseType(docTypeRef.current)) {
        setPoetryStats(analyzePoetryHtml(html));
      }

      lastActiveEditAtRef.current = Date.now();
      scheduleSave();
    },
    onSelectionUpdate: ({ editor: instance }) => {
      if (!typewriterRef.current) return;
      requestAnimationFrame(() => {
        try {
          const { from } = instance.state.selection;
          const coords = instance.view.coordsAtPos(from);
          const targetY = window.innerHeight * 0.42;
          const delta = coords.top - targetY;
          if (Math.abs(delta) > 28) {
            window.scrollBy({ top: delta, behavior: 'smooth' });
          }
        } catch {
          // Abaikan posisi kursor sementara saat node belum ter-mount
        }
      });
    },
  });

  // Trigger decoration refresh whenever syllable toggle or docType changes
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (isVerseType(docType)) {
      setPoetryStats(analyzePoetryHtml(editor.getHTML()));
    }
    editor.view.dispatch(editor.state.tr);
  }, [editor, showSyllables, docType]);

  // Save manual snapshot helper
  const handleManualSnapshot = useCallback(async () => {
    await flushPendingSave();
    const current = latestDocRef.current;
    await createSnapshot(
      current.id,
      {
        title: current.title,
        contentHtml: current.contentHtml,
        wordCount: current.wordCount,
      },
      'manual'
    );
    hasChangesSinceSnapshotRef.current = false;
    lastSnapshotAtRef.current = Date.now();
    showToast('Snapshot versi lokal tersimpan.');
  }, [flushPendingSave, showToast]);

  // Restore snapshot handler
  const handleRestoreSnapshot = useCallback(
    async (snapshot: DocumentSnapshot) => {
      await flushPendingSave();
      const restored = await restoreSnapshot(snapshot);
      if (!restored) return;

      latestDocRef.current = { ...restored };
      sessionBaselineWordsRef.current = Math.max(
        sessionBaselineWordsRef.current,
        restored.wordCount
      );
      setTitle(restored.title);
      setWordCount(restored.wordCount);
      setLastSavedAt(restored.updatedAt);
      setSaveStatus('saved');

      if (editor && !editor.isDestroyed) {
        editor.commands.setContent(restored.contentHtml || '<p></p>', false);
      }
      if (isVerseType(docTypeRef.current)) {
        setPoetryStats(analyzePoetryHtml(restored.contentHtml));
      }
      hasChangesSinceSnapshotRef.current = false;
      lastSnapshotAtRef.current = Date.now();
      showToast('Versi dipulihkan. Kondisi sebelumnya disimpan otomatis.');
    },
    [editor, flushPendingSave, showToast]
  );

  // Catat menit menulis aktif secara berkala & auto-snapshot tiap 10 menit perubahan aktif
  useEffect(() => {
    const interval = window.setInterval(() => {
      const lastEdit = lastActiveEditAtRef.current;
      if (lastEdit !== null && Date.now() - lastEdit < 65_000) {
        void recordDailyActiveMinutes(1);
      }

      if (!hasChangesSinceSnapshotRef.current) return;
      if (Date.now() - lastSnapshotAtRef.current < AUTO_SNAPSHOT_INTERVAL_MS) return;

      const current = latestDocRef.current;
      hasChangesSinceSnapshotRef.current = false;
      lastSnapshotAtRef.current = Date.now();
      void createSnapshot(
        current.id,
        {
          title: current.title,
          contentHtml: current.contentHtml,
          wordCount: current.wordCount,
        },
        'auto'
      );
    }, 60_000);

    return () => window.clearInterval(interval);
  }, []);

  // Flush saat beforeunload, visibilitychange, dan unmount
  useEffect(() => {
    const onBeforeUnload = () => {
      void flushPendingSave();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushPendingSave();
      }
    };

    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void flushPendingSave();
    };
  }, [flushPendingSave]);

  // Pintasan editor: Ctrl+S (manual snapshot) & Ctrl+Shift+F (Focus / Zen Mode)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void handleManualSnapshot();
      } else if (mod && event.shiftKey && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        toggleFocusMode();
      } else if (event.key === 'Escape' && focusMode && !snapshotOpen) {
        setFocusMode(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleManualSnapshot, toggleFocusMode, focusMode, setFocusMode, snapshotOpen]);

  // Field change handlers
  const handleTitleChange = (value: string) => {
    const singleLine = value.replace(/\r?\n/g, ' ');
    setTitle(singleLine);
    latestDocRef.current = { ...latestDocRef.current, title: singleLine };
    scheduleSave();
  };

  const handleSubtitleChange = (value: string) => {
    const singleLine = value.replace(/\r?\n/g, ' ');
    setSubtitle(singleLine);
    latestDocRef.current = { ...latestDocRef.current, subtitle: singleLine };
    scheduleSave();
  };

  const handleTypeChange = (nextType: DocType) => {
    setDocType(nextType);
    latestDocRef.current = { ...latestDocRef.current, type: nextType };
    scheduleSave();
    const meta = DOC_TYPE_OPTIONS.find((o) => o.value === nextType);
    if (meta) showToast(`Mode ${meta.label} — ${meta.hint}`);
  };

  const handleStatusChange = (nextStatus: DocStatus) => {
    setStatus(nextStatus);
    latestDocRef.current = { ...latestDocRef.current, status: nextStatus };
    scheduleSave();
  };

  const handleTogglePin = () => {
    setPinned((prev) => {
      const next = !prev;
      latestDocRef.current = { ...latestDocRef.current, pinned: next };
      scheduleSave();
      showToast(next ? 'Draf disematkan di atas.' : 'Semat dilepas.');
      return next;
    });
  };

  const handleToggleSyllables = () => {
    setShowSyllables((prev) => {
      const next = !prev;
      latestDocRef.current = { ...latestDocRef.current, showSyllables: next };
      scheduleSave();
      return next;
    });
  };

  const handleToggleTypewriter = () => {
    const next = !settings.typewriterMode;
    void db.settings.update('singleton', { typewriterMode: next });
    showToast(next ? 'Typewriter Mode aktif.' : 'Typewriter Mode nonaktif.');
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#+/, '').toLowerCase();
    if (!cleaned || tags.includes(cleaned)) {
      setTagInput('');
      return;
    }
    const nextTags = [...tags, cleaned];
    setTags(nextTags);
    latestDocRef.current = { ...latestDocRef.current, tags: nextTags };
    setTagInput('');
    scheduleSave();
  };

  const removeTag = (tagToRemove: string) => {
    const nextTags = tags.filter((t) => t !== tagToRemove);
    setTags(nextTags);
    latestDocRef.current = { ...latestDocRef.current, tags: nextTags };
    scheduleSave();
  };

  const handleBack = async () => {
    setFocusMode(false);
    await flushPendingSave();
    onBackToVault();
  };

  const showSubtitleField =
    docType === 'essay' || docType === 'prose_poem' || forceShowSubtitle || subtitle.length > 0;
  const isVerse = isVerseType(docType);

  const proseClasses = [
    'yohaku-prose',
    `yohaku-mode-${docType}`,
    `yohaku-prose-size-${settings.editorFontSize}`,
    useParagraphIndent && !isVerse ? 'yohaku-indented' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={`relative ${focusMode ? 'pt-6 pb-28' : 'pb-6'}`}>
      {/* Focus Mode quiet exit bar */}
      {focusMode && (
        <div className="fixed top-4 right-4 z-40 flex items-center gap-1.5 opacity-45 hover:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleToggleTypewriter}
            title="Toggle Typewriter Mode"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full border text-xs backdrop-blur-md transition-colors cursor-pointer ${
              settings.typewriterMode
                ? 'bg-accent-soft/90 border-accent/40 text-accent-text'
                : 'bg-surface/85 border-border-subtle text-ink-secondary hover:text-ink'
            }`}
          >
            <AlignCenter className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span className="hidden sm:inline">Typewriter</span>
          </button>
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            title="Keluar Focus Mode (Ctrl+Shift+F / Esc)"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-surface/85 border border-border-subtle text-xs font-medium text-ink backdrop-blur-md hover:bg-surface transition-colors cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
            <span>Selesai Fokus</span>
          </button>
        </div>
      )}

      {/* Editor top bar (hidden in Focus Mode) */}
      {!focusMode && (
        <div className="sticky top-14 md:top-0 z-20 -mx-5 md:-mx-10 px-5 md:px-10 py-2.5 mb-5 bg-canvas/90 backdrop-blur-md border-b border-border-subtle/70">
          <div className="max-w-[680px] mx-auto flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 -ml-2 rounded-full text-xs font-medium text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
              <span className="hidden sm:inline">Vault</span>
            </button>

            <div className="flex items-center gap-1 sm:gap-1.5">
              <button
                type="button"
                onClick={handleTogglePin}
                title={pinned ? 'Lepas semat' : 'Sematkan draf'}
                aria-label="Sematkan draf"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  pinned
                    ? 'bg-accent-soft text-accent-text'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
                }`}
              >
                <Pin className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              <button
                type="button"
                onClick={handleToggleTypewriter}
                title="Typewriter Mode (jaga baris aktif di tengah layar)"
                aria-label="Toggle Typewriter Mode"
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  settings.typewriterMode
                    ? 'bg-accent-soft text-accent-text'
                    : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
                }`}
              >
                <AlignCenter className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              <button
                type="button"
                onClick={() => setSnapshotOpen(true)}
                title="Riwayat versi lokal (Ctrl+S untuk simpan snapshot)"
                aria-label="Buka riwayat versi"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <History className="w-4 h-4" strokeWidth={1.6} />
              </button>

              <button
                type="button"
                onClick={() => setFocusMode(true)}
                title="Focus / Zen Mode (Ctrl+Shift+F)"
                aria-label="Masuk Focus Mode"
                className="w-8 h-8 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.6} />
              </button>

              <SubstackCopyMenu getLatestDocument={() => latestDocRef.current} />
            </div>
          </div>
        </div>
      )}

      {/* Centered Editorial Writing Canvas */}
      <div className="yohaku-editor-shell">
        {/* Document Metadata: Mode, Status, Tags (hidden in Focus Mode) */}
        {!focusMode && (
          <div className="mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* 4 Preset Mode Tulisan */}
              <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-full bg-surface-muted/80 border border-border-subtle/70">
                {DOC_TYPE_OPTIONS.map((opt) => {
                  const active = docType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleTypeChange(opt.value)}
                      title={opt.hint}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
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

              {/* Status Select */}
              <select
                aria-label="Status tulisan"
                value={status}
                onChange={(e) => handleStatusChange(e.target.value as DocStatus)}
                className="h-7 px-2.5 rounded-full bg-surface border border-border-subtle text-[11px] font-medium text-ink-secondary focus:outline-none focus:border-accent cursor-pointer"
              >
                {DOC_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Tags row */}
            <div className="flex flex-wrap items-center gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-accent-soft/75 text-accent-text text-[11px] font-medium"
                >
                  <span>#{tag}</span>
                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    aria-label={`Hapus tag ${tag}`}
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="w-3 h-3" strokeWidth={2} />
                  </button>
                </span>
              ))}

              {showTagInput ? (
                <input
                  type="text"
                  autoFocus
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      addTag(tagInput);
                    } else if (e.key === 'Escape') {
                      setTagInput('');
                      setShowTagInput(false);
                    }
                  }}
                  onBlur={() => {
                    if (tagInput.trim()) addTag(tagInput);
                    setShowTagInput(false);
                  }}
                  placeholder="Tambah tag…"
                  className="h-6 w-28 px-2.5 rounded-full bg-surface border border-border-strong text-[11px] text-ink placeholder:text-ink-tertiary focus:outline-none focus:border-accent"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowTagInput(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-ink-tertiary hover:text-ink-secondary hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  <Tag className="w-3 h-3" strokeWidth={1.6} />
                  <span>Tag</span>
                </button>
              )}

              {!showSubtitleField && (
                <button
                  type="button"
                  onClick={() => setForceShowSubtitle(true)}
                  className="ml-1 px-2 py-0.5 rounded-full text-[11px] text-ink-tertiary hover:text-ink-secondary hover:bg-surface-muted transition-colors cursor-pointer"
                >
                  + Subjudul
                </button>
              )}
            </div>
          </div>
        )}

        {/* Title & Subtitle (Substack Editorial Header) */}
        <div className="mb-5 space-y-2">
          <textarea
            ref={titleRef}
            rows={1}
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (showSubtitleField && subtitleRef.current) {
                  subtitleRef.current.focus();
                } else {
                  editor?.commands.focus('start');
                }
              }
            }}
            placeholder="Judul tulisan…"
            className="yohaku-title-input text-[28px] md:text-[38px] font-medium leading-[1.18] tracking-[-0.02em] text-ink"
          />

          {showSubtitleField && (
            <textarea
              ref={subtitleRef}
              rows={1}
              value={subtitle}
              onChange={(e) => handleSubtitleChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  editor?.commands.focus('start');
                }
              }}
              placeholder="Subjudul singkat (opsional)…"
              className="yohaku-subtitle-input text-[17px] md:text-[20px] italic leading-[1.45] text-ink-secondary"
            />
          )}
        </div>

        {/* Minimal Formatting Toolbar (hidden in Focus Mode) */}
        {!focusMode && editor && (
          <div className="mb-6 pb-2.5 border-b border-border-subtle flex items-center gap-0.5 overflow-x-auto">
            <ToolbarButton
              active={editor.isActive('bold')}
              onClick={() => editor.chain().focus().toggleBold().run()}
              title="Tebal (Ctrl+B)"
            >
              <Bold className="w-4 h-4" strokeWidth={1.8} />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('italic')}
              onClick={() => editor.chain().focus().toggleItalic().run()}
              title="Miring (Ctrl+I)"
            >
              <Italic className="w-4 h-4" strokeWidth={1.8} />
            </ToolbarButton>

            <span className="w-px h-4 bg-border-subtle mx-1.5 shrink-0" />

            <ToolbarButton
              active={editor.isActive('heading', { level: 2 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
              title="Heading 2"
            >
              <Heading2 className="w-4 h-4" strokeWidth={1.6} />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('heading', { level: 3 })}
              onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
              title="Heading 3"
            >
              <Heading3 className="w-4 h-4" strokeWidth={1.6} />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('blockquote')}
              onClick={() => editor.chain().focus().toggleBlockquote().run()}
              title="Kutipan"
            >
              <Quote className="w-4 h-4" strokeWidth={1.6} />
            </ToolbarButton>
            <ToolbarButton
              active={editor.isActive('bulletList')}
              onClick={() => editor.chain().focus().toggleBulletList().run()}
              title="Daftar poin"
            >
              <List className="w-4 h-4" strokeWidth={1.6} />
            </ToolbarButton>
            <ToolbarButton
              onClick={() => editor.chain().focus().setHorizontalRule().run()}
              title="Pemisah bagian (---)"
            >
              <Minus className="w-4 h-4" strokeWidth={1.6} />
            </ToolbarButton>

            {!isVerse && (
              <>
                <span className="w-px h-4 bg-border-subtle mx-1.5 shrink-0" />
                <ToolbarButton
                  active={useParagraphIndent}
                  onClick={() => {
                    handleToggleIndent();
                    editor.commands.focus();
                  }}
                  title="Indentasi awal paragraf (Tab)"
                >
                  <Indent className="w-4 h-4" strokeWidth={1.6} />
                </ToolbarButton>
              </>
            )}

            <span className="ml-auto pl-3 text-[11px] text-ink-tertiary hidden sm:inline shrink-0">
              {isVerse ? 'Enter: baris · Enter 2×: bait' : 'Tab: indentasi'}
            </span>
          </div>
        )}

        {/* TipTap ProseMirror Surface */}
        <EditorContent editor={editor} className={proseClasses} />

        {/* Calm Counters Footer (hidden in Focus Mode) */}
        {!focusMode && (
          <EditorFooter
            docType={docType}
            wordCount={wordCount}
            todayWordsAdded={todayWordsAdded}
            lineCount={poetryStats.lineCount}
            stanzaCount={poetryStats.stanzaCount}
            showSyllables={showSyllables}
            onToggleSyllables={handleToggleSyllables}
            saveStatus={saveStatus}
            lastSavedAt={lastSavedAt}
          />
        )}
      </div>

      {/* Local Version Snapshots Drawer */}
      <SnapshotDrawer
        open={snapshotOpen}
        documentId={initialDoc.id}
        onClose={() => setSnapshotOpen(false)}
        onSaveManualSnapshot={() => void handleManualSnapshot()}
        onRestoreSnapshot={handleRestoreSnapshot}
      />
    </div>
  );
}

interface ToolbarButtonProps {
  active?: boolean;
  onClick: () => void;
  title: string;
  children: React.ReactNode;
}

function ToolbarButton({ active, onClick, title, children }: ToolbarButtonProps) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={title}
      aria-label={title}
      aria-pressed={active}
      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
        active
          ? 'bg-accent-soft text-accent-text'
          : 'text-ink-secondary hover:text-ink hover:bg-surface-muted'
      }`}
    >
      {children}
    </button>
  );
}
