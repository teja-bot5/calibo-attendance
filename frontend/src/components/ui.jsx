// Shared UI kit. Keep every screen built from these so the whole app feels like one product.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CheckCircle2, Loader2, X, XCircle } from "lucide-react";

const cx = (...c) => c.filter(Boolean).join(" ");
export { cx };

export function Button({ variant = "primary", size = "md", loading, className, children, ...props }) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-(--radius-pill) font-normal transition select-none " +
    "disabled:opacity-40 disabled:cursor-not-allowed active:scale-[0.98]";
  const sizes = { md: "h-11 px-6 label text-[14px]", sm: "h-9 px-4 text-[13px]" };
  const variants = {
    primary: "bg-ink text-white hover:bg-black",
    secondary: "bg-white text-ink border border-line hover:border-ink",
    ghost: "text-ink hover:bg-muted",
    accent: "bg-accent text-ink hover:brightness-95",
    danger: "bg-white text-danger border border-line hover:border-danger",
  };
  return (
    <button className={cx(base, sizes[size], variants[variant], className)} disabled={loading || props.disabled} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Chip({ tone = "neutral", className, children }) {
  const tones = {
    neutral: "bg-muted text-ink-soft",
    info: "bg-leave-bg text-leave",
    accent: "bg-accent-soft text-ink",
    ok: "bg-present-bg text-present",
    warn: "bg-late-bg text-late",
    bad: "bg-absent-bg text-absent",
  };
  return (
    <span className={cx("inline-flex items-center gap-1 rounded-full px-2.5 py-1 label-sm whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

export const STATUS = {
  PRESENT: { label: "Present", short: "P", text: "text-present", bg: "bg-present-bg", dot: "bg-present" },
  LATE: { label: "Late", short: "L", text: "text-late", bg: "bg-late-bg", dot: "bg-late" },
  ABSENT: { label: "Absent", short: "A", text: "text-absent", bg: "bg-absent-bg", dot: "bg-absent" },
  ON_LEAVE: { label: "On leave", short: "OL", text: "text-leave", bg: "bg-leave-bg", dot: "bg-leave" },
};

export const LEAVE_TONE = { PENDING: "accent", APPROVED: "ok", REJECTED: "bad", CANCELLED: "neutral" };

export function Spinner({ label = "Loading" }) {
  return (
    <div className="flex items-center justify-center gap-2 py-16 text-ink-soft" role="status">
      <Loader2 className="size-4 animate-spin" aria-hidden /> <span className="label">{label}…</span>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex flex-col items-center text-center py-16 px-6">
      {Icon && (
        <div className="mb-4 grid size-12 place-items-center rounded-full bg-muted">
          <Icon className="size-5 text-ink-soft" aria-hidden />
        </div>
      )}
      <p className="h-sm">{title}</p>
      {children && <p className="mt-1 max-w-sm text-ink-soft">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="card flex items-center justify-between gap-4 border-absent-bg bg-absent-bg/40 p-4" role="alert">
      <p className="text-absent">{error.message}</p>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function PageHeader({ eyebrow, title, children, actions }) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="label text-ink-soft mb-2">{eyebrow}</p>}
        <h1 className="h-lg">{title}</h1>
        {children && <p className="mt-2 text-ink-soft max-w-xl">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, tone, hint }) {
  const color = { ok: "text-present", bad: "text-absent", warn: "text-late", info: "text-leave" }[tone] || "text-ink";
  return (
    <div className="card p-4">
      <p className="label text-ink-soft">{label}</p>
      <p className={cx("mt-2 font-display text-[33px] leading-none", color)}>{value}</p>
      {hint && <p className="mt-2 label-sm text-ink-soft">{hint}</p>}
    </div>
  );
}

export function Avatar({ name, size = "md" }) {
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  // stable soft tint per person
  const tints = ["#fff6d6", "#e8f1ff", "#e6f4ea", "#f3e8fd", "#fde8e4", "#e4f7f6"];
  const tint = tints[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % tints.length];
  const s = size === "sm" ? "size-8 text-[11px]" : "size-10 text-[13px]";
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-full text-ink", s)} style={{ background: tint }} aria-hidden>
      {initials}
    </span>
  );
}

export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/30 p-0 sm:p-6" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-label={title}
        className="w-full sm:max-w-lg bg-white rounded-t-[24px] sm:rounded-[24px] max-h-[92vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 pt-6">
          <h2 className="h-sm">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 hover:bg-muted" aria-label="Close"><X className="size-4" /></button>
        </div>
        <div className="px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, error, children }) {
  return (
    <label className="block">
      <span className="label text-ink-soft">{label}</span>
      <div className="mt-1.5">{children}</div>
      {error ? <span className="mt-1 block label-sm text-danger">{error}</span>
        : hint && <span className="mt-1 block label-sm text-ink-soft">{hint}</span>}
    </label>
  );
}

// ---------- toasts ----------
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((message, tone = "ok") => {
    const id = Math.random().toString(36).slice(2);
    setItems((xs) => [...xs, { id, message, tone }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2 sm:bottom-6" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className="pointer-events-auto flex items-center gap-2 rounded-full bg-[#4a4d51] px-4 py-2.5 text-white shadow-sm">
            {t.tone === "bad" ? <XCircle className="size-4 text-[#ff8a80]" /> : <CheckCircle2 className="size-4 text-accent" />}
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
