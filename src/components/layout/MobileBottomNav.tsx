import { Plus } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { NAV_ITEMS } from './navItems';

export function MobileBottomNav() {
  const activeTab = useUIStore((s) => s.activeTab);
  const focusMode = useUIStore((s) => s.focusMode);
  const setActiveTab = useUIStore((s) => s.setActiveTab);
  const setActiveModal = useUIStore((s) => s.setActiveModal);

  if (focusMode && activeTab === 'write') return null;

  const leftItems = NAV_ITEMS.slice(0, 2); // Tulis, Bacaan
  const rightItems = NAV_ITEMS.slice(2, 4); // Ritme, Pengaturan

  const renderSlot = (item: (typeof NAV_ITEMS)[number]) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveTab(item.id)}
        aria-current={isActive ? 'page' : undefined}
        className={`flex flex-col items-center justify-center gap-0.5 min-w-0 flex-1 h-12 rounded-2xl transition-colors cursor-pointer ${
          isActive ? 'text-accent' : 'text-on-dark-muted hover:text-on-dark'
        }`}
      >
        <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 1.9 : 1.5} />
        <span className="text-[10px] font-medium tracking-tight truncate">
          {item.shortLabel}
        </span>
      </button>
    );
  };

  return (
    <div
      className="md:hidden fixed inset-x-0 bottom-0 z-40 px-4 pointer-events-none"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
    >
      <nav
        aria-label="Navigasi bawah mobile"
        className="pointer-events-auto mx-auto max-w-[400px] h-[66px] px-2.5 flex items-center justify-between gap-1 rounded-[32px] bg-nav-dark text-on-dark border border-white/10"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        {leftItems.map(renderSlot)}

        {/* Center primary action button (+) */}
        <div className="px-1.5 flex items-center justify-center shrink-0">
          <button
            type="button"
            onClick={() => setActiveModal('quick_action')}
            aria-label="Aksi cepat baru"
            className="w-12 h-12 rounded-full bg-accent text-[#1C1B18] flex items-center justify-center active:scale-95 hover:bg-accent-hover transition-all cursor-pointer"
            style={{ boxShadow: 'var(--shadow-accent)' }}
          >
            <Plus className="w-6 h-6" strokeWidth={2.1} />
          </button>
        </div>

        {rightItems.map(renderSlot)}
      </nav>
    </div>
  );
}
