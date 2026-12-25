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
        className={`fixed left-1/2 bottom-6 z-[100] -translate-x-1/2 transition-all duration-300 ${
          toast ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
        }`}
      >
        {toast && (
          <div
            className={`glass flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold shadow-xl ${
              toast.isError
                ? 'border-[var(--color-sale)]/45 bg-white text-[var(--color-sale)]'
                : 'border-[var(--color-mint)] bg-[var(--color-card)] text-[var(--color-accent-deep)]'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                toast.isError ? 'bg-[var(--color-sale)]' : 'bg-[var(--color-amber)]'
              }`}
            />
            {toast.message}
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
