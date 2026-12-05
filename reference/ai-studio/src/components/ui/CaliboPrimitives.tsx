import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Loader2 } from 'lucide-react';

/**
 * Signature Moment #1: Tactile Primary Button.
 * Two layers: dark ink base underneath a lifted yellow face (#FFC412) that sinks 3px on press.
 * Reserved strictly for the single primary action on a screen.
 */
export function TactileButton({
  children,
  onClick,
  type = 'button',
  form,
  disabled = false,
  loading = false,
  className = '',
  fullWidth = false,
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit';
  form?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  fullWidth?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const reduced = useReducedMotion();

  return (
    <div className={`relative inline-block ${fullWidth ? 'w-full' : ''} ${className}`}>
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full translate-y-[3px]"
        style={{ backgroundColor: disabled ? 'var(--rule-strong)' : 'var(--ink)' }}
      />
      <button
        type={type}
        form={form}
        disabled={disabled || loading}
        onClick={onClick}
        onPointerDown={() => !disabled && setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        className={`relative z-10 inline-flex items-center justify-center gap-2 rounded-full px-6 min-h-[44px] text-[14px] font-medium whitespace-nowrap shrink-0 border transition-transform ${
          fullWidth ? 'w-full' : ''
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        style={{
          backgroundColor: disabled ? 'var(--tint)' : 'var(--accent)',
          color: 'var(--ink)',
          borderColor: disabled ? 'var(--rule-strong)' : 'var(--ink)',
          transform: pressed && !reduced ? 'translateY(3px)' : 'translateY(0px)',
          transitionDuration: reduced ? '0ms' : '80ms',
        }}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        <span>{children}</span>
      </button>
    </div>
  );
}

export function SecondaryButton({
  children,
  onClick,
  type = 'button',
  disabled = false,
  loading = false,
  danger = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  loading?: boolean;
  danger?: boolean;
  className?: string;
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-full px-4 min-h-[40px] md:min-h-[40px] text-[14px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:bg-[var(--tint)]'
      } ${className}`}
      style={{
        backgroundColor: 'var(--sheet)',
        color: danger ? 'var(--danger)' : 'var(--ink)',
        borderColor: danger ? 'var(--danger)' : 'var(--rule)',
      }}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      <span>{children}</span>
    </button>
  );
}

/**
 * Signature Moment #3: Hold-to-submit button (600ms left-to-right sweep).
 * Prevents accidental submissions without requiring a confirmation modal.
 */
export function HoldToSubmitButton({
  label,
  disabled = false,
  loading = false,
  onComplete,
  fullWidth = false,
}: {
  label: string;
  disabled?: boolean;
  loading?: boolean;
  onComplete: () => void;
  fullWidth?: boolean;
}) {
  const [progress, setProgress] = useState(0);
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const reduced = useReducedMotion();

  const DURATION = reduced ? 120 : 600;

  const stopHold = () => {
    setHolding(false);
    if (timerRef.current) {
      cancelAnimationFrame(timerRef.current);
      timerRef.current = null;
    }
    setProgress(0);
  };

  const startHold = () => {
    if (disabled || loading || holding) return;
    setHolding(true);
    startRef.current = performance.now();

    const tick = (now: number) => {
      const pct = Math.min(1, (now - startRef.current) / DURATION);
      setProgress(pct);
      if (pct >= 1) {
        stopHold();
        onComplete();
      } else {
        timerRef.current = requestAnimationFrame(tick);
      }
    };
    timerRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => () => stopHold(), []);

  return (
    <div className={`relative inline-block select-none ${fullWidth ? 'w-full' : ''}`}>
      <div
        aria-hidden="true"
        className="absolute inset-0 rounded-full translate-y-[3px]"
        style={{ backgroundColor: disabled ? 'var(--rule-strong)' : 'var(--ink)' }}
      />
      <button
        type="button"
        disabled={disabled || loading}
        onPointerDown={startHold}
        onPointerUp={stopHold}
        onPointerLeave={stopHold}
        onPointerCancel={stopHold}
        onKeyDown={(e) => {
          if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
            e.preventDefault();
            startHold();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') stopHold();
        }}
        aria-label={`${label} (press and hold to submit)`}
        className={`relative z-10 overflow-hidden inline-flex items-center justify-center gap-2 rounded-full px-6 min-h-[44px] text-[14px] font-medium whitespace-nowrap shrink-0 border transition-transform ${
          fullWidth ? 'w-full' : ''
        } ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
        style={{
          backgroundColor: disabled ? 'var(--tint)' : 'var(--accent)',
          color: 'var(--ink)',
          borderColor: disabled ? 'var(--rule-strong)' : 'var(--ink)',
          transform: holding && !reduced ? 'translateY(2px)' : 'translateY(0px)',
        }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 pointer-events-none"
          style={{
            width: `${Math.round(progress * 100)}%`,
            backgroundColor: 'rgba(28, 28, 26, 0.16)',
          }}
        />
        {loading && <Loader2 className="w-4 h-4 animate-spin relative z-10" />}
        <span className="relative z-10">{holding ? 'Keep holding…' : label}</span>
      </button>
    </div>
  );
}

/**
 * Signature Moment #5: The % counts up, once per day on Learner home.
 */
export function CountUpPercentage({ value, animateOnceKey }: { value: number | null; animateOnceKey?: string }) {
  const reduced = useReducedMotion();
  const [display, setDisplay] = useState<number | null>(value);

  useEffect(() => {
    if (value === null || reduced) {
      setDisplay(value);
      return;
    }
    if (animateOnceKey) {
      try {
        const seen = sessionStorage.getItem(animateOnceKey);
        if (seen === '1') {
          setDisplay(value);
          return;
        }
        sessionStorage.setItem(animateOnceKey, '1');
      } catch {
        // ignore storage restrictions
      }
    }

    let raf = 0;
    const start = performance.now();
    const duration = 700;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(value * eased * 10) / 10);
      if (t < 1) raf = requestAnimationFrame(tick);
      else setDisplay(value);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, animateOnceKey, reduced]);

  if (display === null) return <span>—</span>;
  return <span>{Number.isInteger(display) ? `${display}%` : `${display.toFixed(1)}%`}</span>;
}

/**
 * Signature Moment #4: Rubber stamp badge with subtle press animation on mount.
 */
export function StampBadge({
  status,
}: {
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' | 'REVOKED' | string;
}) {
  const reduced = useReducedMotion();
  const styles: Record<string, { label: string; color: string; bg: string; border: string }> = {
    APPROVED: { label: 'Approved', color: 'var(--st-present-text)', bg: 'var(--st-present-tint)', border: 'var(--st-present-dot)' },
    REJECTED: { label: 'Rejected', color: 'var(--st-absent-text)', bg: 'var(--st-absent-tint)', border: 'var(--st-absent-dot)' },
    PENDING: { label: 'Pending', color: 'var(--st-late-text)', bg: 'var(--accent-soft)', border: 'var(--st-late-dot)' },
    CANCELLED: { label: 'Cancelled', color: 'var(--ink-2)', bg: 'var(--tint)', border: 'var(--rule-strong)' },
    REVOKED: { label: 'Revoked', color: 'var(--st-absent-text)', bg: 'var(--st-absent-tint)', border: 'var(--st-absent-dot)' },
  };
  const cfg = styles[status] || styles.PENDING;

  return (
    <motion.span
      initial={reduced ? false : { scale: 1.15, rotate: -4, opacity: 0.7 }}
      animate={{ scale: 1, rotate: status === 'APPROVED' || status === 'REJECTED' ? -2 : 0, opacity: 1 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[6px] border text-[12px] font-medium whitespace-nowrap"
      style={{ color: cfg.color, backgroundColor: cfg.bg, borderColor: cfg.border }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: cfg.border }} />
      {cfg.label}
    </motion.span>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] px-6 py-12 text-center flex flex-col items-center">
      <div className="w-10 h-10 rounded-full bg-[var(--tint)] text-[var(--ink-2)] flex items-center justify-center mb-3">
        {icon}
      </div>
      <p className="text-[15px] font-medium text-[var(--ink)]">{title}</p>
      <p className="text-[14px] text-[var(--ink-2)] mt-1 max-w-md">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function SkeletonRows({ count = 6 }: { count?: number }) {
  return (
    <div className="rounded-[12px] border border-[var(--rule)] bg-[var(--sheet)] divide-y divide-[var(--rule)]">
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="px-4 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1">
            <div className="w-8 h-8 rounded-full bg-[var(--tint)]" />
            <div className="h-3.5 w-40 rounded bg-[var(--tint)]" />
          </div>
          <div className="h-3.5 w-20 rounded bg-[var(--tint)]" />
        </div>
      ))}
    </div>
  );
}
