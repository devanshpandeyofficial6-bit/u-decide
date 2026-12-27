import { createContext, useContext, useState, useCallback, useRef } from 'react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);

  const showToast = useCallback((message, isError = false) => {
    clearTimeout(timerRef.current);
    setToast({ message, isError });
    timerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={`fixed left-1/2 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[100] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 transition-all duration-300 md:bottom-6 md:w-auto ${
          toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {toast && (
          <div
            className={`glass flex items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-center text-xs font-semibold shadow-xl sm:rounded-full sm:px-5 sm:text-sm ${
              toast.isError
                ? 'border-[var(--color-sale)]/45 bg-white text-[var(--color-sale)]'
                : 'border-[var(--color-mint)] bg-[var(--color-card)] text-[var(--color-accent-deep)]'
            }`}
          >
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                toast.isError ? 'bg-[var(--color-sale)]' : 'bg-[var(--color-amber)]'
              }`}
            />
            <span className="min-w-0 break-words">{toast.message}</span>
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
