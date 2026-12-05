import React, { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, AlertCircle, X } from 'lucide-react';

interface ToastItem {
  id: number;
  message: string;
  tone: 'default' | 'error';
}

interface ToastContextValue {
  showToast: (message: string, tone?: 'default' | 'error') => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const reduced = useReducedMotion();

  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, tone: 'default' | 'error' = 'default') => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[calc(100%-32px)] max-w-md pointer-events-none"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={reduced ? { opacity: 1 } : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
              transition={{ duration: 0.16, ease: 'easeOut' }}
              className="pointer-events-auto flex items-center justify-between gap-3 rounded-[12px] px-4 py-3 text-[14px] border"
              style={{
                backgroundColor: t.tone === 'error' ? 'var(--danger)' : 'var(--ink)',
                color: '#FFFFFF',
                borderColor: t.tone === 'error' ? 'var(--danger)' : 'var(--ink)',
                boxShadow: 'var(--shadow-float)',
              }}
            >
              <div className="flex items-center gap-2.5">
                {t.tone === 'error' ? (
                  <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                ) : (
                  <Check className="w-4 h-4 shrink-0 text-[var(--accent)]" strokeWidth={2} />
                )}
                <span>{t.message}</span>
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                aria-label="Dismiss notification"
                className="p-1 opacity-75 hover:opacity-100"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
