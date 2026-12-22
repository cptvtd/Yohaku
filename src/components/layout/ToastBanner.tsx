import { useUIStore } from '@/store/uiStore';

export function ToastBanner() {
  const toastMessage = useUIStore((s) => s.toastMessage);
  const clearToast = useUIStore((s) => s.clearToast);

  if (!toastMessage) return null;

  return (
    <div className="fixed top-4 right-4 z-50 max-w-sm">
      <button
        type="button"
        onClick={clearToast}
        className="w-full text-left px-4 py-3 rounded-2xl bg-nav-dark text-on-dark text-xs leading-relaxed border border-white/10 cursor-pointer"
        style={{ boxShadow: 'var(--shadow-nav)' }}
      >
        {toastMessage}
      </button>
    </div>
  );
}
