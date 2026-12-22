import { useEffect } from 'react';
import { Search } from 'lucide-react';
import { DesktopSidebar } from '@/components/layout/DesktopSidebar';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { QuickActionSheet } from '@/components/layout/QuickActionSheet';
import { ToastBanner } from '@/components/layout/ToastBanner';
import { ReadingView } from '@/components/reading/ReadingView';
import { RhythmView } from '@/components/rhythm/RhythmView';
import { SettingsView } from '@/components/settings/SettingsView';
import { CommandPalette } from '@/components/vault/CommandPalette';
import { VaultView } from '@/components/vault/VaultView';
import { db, ensureSeedData } from '@/db';
import { applyThemeToDocument, useUIStore } from '@/store/uiStore';

function ActiveTabView() {
  const activeTab = useUIStore((s) => s.activeTab);

  switch (activeTab) {
    case 'write':
      return <VaultView />;
    case 'reading':
      return <ReadingView />;
    case 'rhythm':
      return <RhythmView />;
    case 'settings':
      return <SettingsView />;
  }
}

export function App() {
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const activeModal = useUIStore((s) => s.activeModal);
  const setActiveModal = useUIStore((s) => s.setActiveModal);
  const closeModal = useUIStore((s) => s.closeModal);
  const activeTab = useUIStore((s) => s.activeTab);
  const focusMode = useUIStore((s) => s.focusMode);
  const isZenActive = focusMode && activeTab === 'write';

  // Inisialisasi seed data IndexedDB & sinkronkan tema dari settings tersimpan
  useEffect(() => {
    let active = true;
    ensureSeedData()
      .then(async () => {
        if (!active) return;
        const settings = await db.settings.get('singleton');
        if (settings && active) {
          setTheme(settings.theme);
        }
      })
      .catch((err) => {
        console.error('Gagal menginisialisasi database Yohaku:', err);
      });
    return () => {
      active = false;
    };
  }, [setTheme]);

  // Terapkan tema aktif dan ikuti perubahan sistem bila mode 'system'
  useEffect(() => {
    applyThemeToDocument(theme);
    if (theme !== 'system' || !window.matchMedia) return;

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => applyThemeToDocument('system');
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [theme]);

  // Pintasan keyboard global: Ctrl+\ (collapse sidebar), Ctrl+K (Command Palette) & Esc
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key === '\\') {
        event.preventDefault();
        toggleSidebar();
      } else if (mod && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (activeModal === 'command_palette') {
          closeModal();
        } else {
          setActiveModal('command_palette');
        }
      } else if (event.key === 'Escape') {
        closeModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleSidebar, activeModal, setActiveModal, closeModal]);

  return (
    <div className="min-h-[100dvh] flex bg-canvas text-ink">
      <DesktopSidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact mobile header (hidden in Focus Mode) */}
        {!isZenActive && (
          <header className="md:hidden sticky top-0 z-30 h-14 px-5 flex items-center justify-between bg-canvas/85 backdrop-blur-md border-b border-border-subtle/70">
            <div className="flex items-center gap-2">
              <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-nav-dark text-on-dark">
                <span className="font-prose text-sm leading-none">余</span>
              </span>
              <span className="font-prose text-lg font-medium tracking-tight text-ink">
                Yohaku
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal('command_palette')}
              aria-label="Cari tulisan atau perintah"
              className="w-9 h-9 rounded-full flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              <Search className="w-[18px] h-[18px]" strokeWidth={1.6} />
            </button>
          </header>
        )}

        {/* Main content area */}
        <main
          className={`flex-1 w-full mx-auto px-5 md:px-10 ${
            isZenActive
              ? 'max-w-[780px] pt-8 md:pt-14 pb-20'
              : 'max-w-[760px] pt-6 md:pt-10 pb-28 md:pb-12'
          }`}
        >
          <ActiveTabView />
        </main>
      </div>

      <MobileBottomNav />
      <QuickActionSheet />
      <CommandPalette />
      <ToastBanner />
    </div>
  );
}

export default App;
