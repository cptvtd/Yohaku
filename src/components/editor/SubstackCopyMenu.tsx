import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, Download, FileCode2, Share2 } from 'lucide-react';
import {
  buildMarkdownWithFrontmatter,
  copySubstackToClipboard,
  downloadMarkdownFile,
} from '@/lib/export';
import { useUIStore } from '@/store/uiStore';
import type { WritingDocument } from '@/types';

interface SubstackCopyMenuProps {
  getLatestDocument: () => WritingDocument;
}

export function SubstackCopyMenu({ getLatestDocument }: SubstackCopyMenuProps) {
  const [open, setOpen] = useState(false);
  const [includeHeader, setIncludeHeader] = useState(false);
  const [copiedType, setCopiedType] = useState<'html' | 'md' | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const showToast = useUIStore((s) => s.showToast);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleCopySubstack = async () => {
    try {
      const doc = getLatestDocument();
      await copySubstackToClipboard(doc, { includeHeader });
      setCopiedType('html');
      showToast(
        includeHeader
          ? 'Disalin untuk Substack (dengan judul & subtitle).'
          : 'Disalin untuk Substack (Rich HTML bersih).'
      );
      setTimeout(() => setCopiedType(null), 1800);
      setOpen(false);
    } catch {
      showToast('Gagal menyalin ke clipboard. Coba izinkan akses clipboard.');
    }
  };

  const handleCopyMarkdown = async () => {
    try {
      const doc = getLatestDocument();
      const md = buildMarkdownWithFrontmatter(doc);
      await navigator.clipboard.writeText(md);
      setCopiedType('md');
      showToast('Markdown (dengan YAML frontmatter) disalin.');
      setTimeout(() => setCopiedType(null), 1800);
      setOpen(false);
    } catch {
      showToast('Gagal menyalin Markdown ke clipboard.');
    }
  };

  const handleDownloadMarkdown = () => {
    const doc = getLatestDocument();
    const filename = downloadMarkdownFile(doc);
    showToast(`Mengunduh ${filename}`);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-nav-dark text-on-dark text-xs font-medium hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {copiedType ? (
          <Check className="w-3.5 h-3.5 text-accent" strokeWidth={2} />
        ) : (
          <Share2 className="w-3.5 h-3.5" strokeWidth={1.6} />
        )}
        <span className="hidden sm:inline">Salin / Ekspor</span>
        <ChevronDown className="w-3 h-3 opacity-70" strokeWidth={1.8} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-72 rounded-2xl bg-surface border border-border-subtle p-2 z-40"
          style={{ boxShadow: 'var(--shadow-nav)' }}
        >
          <div className="px-2.5 pt-1.5 pb-2 border-b border-border-subtle">
            <label className="flex items-center gap-2.5 text-xs text-ink-secondary cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeHeader}
                onChange={(e) => setIncludeHeader(e.target.checked)}
                className="accent-[#F28C5C] rounded"
              />
              <span>Sertakan Judul & Subtitle saat salin HTML</span>
            </label>
          </div>

          <div className="pt-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={handleCopySubstack}
              className="w-full flex items-start gap-2.5 px-2.5 py-2.5 rounded-xl text-left hover:bg-accent-soft/70 transition-colors cursor-pointer"
            >
              <Copy className="w-4 h-4 mt-0.5 text-accent-text shrink-0" strokeWidth={1.6} />
              <div>
                <div className="text-xs font-medium text-ink">Salin untuk Substack</div>
                <div className="text-[11px] text-ink-secondary">
                  Rich HTML bersih tanpa &lt;br&gt; ganda
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleCopyMarkdown}
              className="w-full flex items-start gap-2.5 px-2.5 py-2.5 rounded-xl text-left hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <FileCode2 className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0" strokeWidth={1.6} />
              <div>
                <div className="text-xs font-medium text-ink">Salin Markdown</div>
                <div className="text-[11px] text-ink-secondary">
                  Lengkap dengan YAML frontmatter
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={handleDownloadMarkdown}
              className="w-full flex items-start gap-2.5 px-2.5 py-2.5 rounded-xl text-left hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 mt-0.5 text-ink-secondary shrink-0" strokeWidth={1.6} />
              <div>
                <div className="text-xs font-medium text-ink">Unduh file .md</div>
                <div className="text-[11px] text-ink-secondary">
                  Simpan salinan lokal di perangkat
                </div>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
