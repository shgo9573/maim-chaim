import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ComponentPropsWithoutRef, ReactNode, Ref } from 'react';
import { createPortal } from 'react-dom';
import { X } from './fluentIcons';

// חלונית עצה מעוצבת (AppTooltip, ב7): surfaceContainerHigh, מסגרת outlineVariant,
// פינות 8, צל רך, מרוכזת מעל הפקד (נפתחת למטה אם אין מקום), מקס 420,
// מינימום 24/32, מופיעה אחרי השהיה, קיצורי מקלדת בסוגריים — במקום title מקורי
type OtipProps = Omit<ComponentPropsWithoutRef<'button'>, 'title'> & {
  label?: string;
  shortcut?: string;
  ref?: Ref<HTMLButtonElement>;
};

export function Otip({ label, shortcut, children, className = '', ref: callerRef, ...rest }: OtipProps) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const showTimer = useRef<number | undefined>(undefined);
  const touchSeen = useRef(false);
  const [tip, setTip] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const hide = () => {
    window.clearTimeout(showTimer.current);
    setTip(null);
  };
  const schedule = () => {
    if (!label) return;
    window.clearTimeout(showTimer.current);
    showTimer.current = window.setTimeout(() => {
      const el = btnRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const below = r.top < 72; // אין מקום מעל (גובה עצה + מרווח)
      setTip({ x: r.left + r.width / 2, y: below ? r.bottom + 8 : r.top - 8, below });
    }, 400);
  };
  useLayoutEffect(() => {
    if (!tip || !tipRef.current) return;
    const half = tipRef.current.offsetWidth / 2 + 4;
    const cx = Math.min(Math.max(tip.x, half), window.innerWidth - half);
    if (Math.abs(cx - tip.x) > 0.5) setTip({ ...tip, x: cx });
  }, [tip]);
  useEffect(() => {
    if (!tip) return;
    const hideOnMove = () => setTip(null);
    window.addEventListener('scroll', hideOnMove, true);
    window.addEventListener('resize', hideOnMove);
    return () => {
      window.removeEventListener('scroll', hideOnMove, true);
      window.removeEventListener('resize', hideOnMove);
    };
  }, [tip]);
  useEffect(() => () => window.clearTimeout(showTimer.current), []);
  return (
    <>
      <button
        {...rest}
        ref={(el) => {
          btnRef.current = el;
          if (typeof callerRef === 'function') callerRef(el);
          else if (callerRef) (callerRef as { current: HTMLButtonElement | null }).current = el;
        }}
        aria-label={label || rest['aria-label']}
        className={className}
        onMouseEnter={(e) => {
          if (!touchSeen.current) schedule();
          rest.onMouseEnter?.(e);
        }}
        onMouseLeave={(e) => {
          hide();
          rest.onMouseLeave?.(e);
        }}
        onBlur={(e) => {
          hide();
          rest.onBlur?.(e);
        }}
        onFocus={(e) => {
          if (!touchSeen.current) schedule();
          rest.onFocus?.(e);
        }}
        onTouchStart={(e) => {
          touchSeen.current = true;
          hide();
          rest.onTouchStart?.(e);
        }}
        onClick={(e) => {
          hide();
          rest.onClick?.(e);
        }}
      >
        {children}
      </button>
      {tip &&
        label &&
        createPortal(
          <div
            ref={tipRef}
            role="tooltip"
            className={`otip ${shortcut ? 'otip-rich' : ''} ${tip.below ? 'otip-below' : ''}`}
            style={{ left: tip.x, top: tip.y }}
          >
            {shortcut ? `${label} (${shortcut})` : label}
          </div>,
          document.body,
        )}
    </>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 p-10 text-on-variant">
      <div className="spinner" />
      {label && <div className="text-sm">{label}</div>}
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  width = 'max-w-lg',
}: {
  title?: string;
  onClose: () => void;
  children: ReactNode;
  width?: string;
}) {
  return (
    <div
      className="dialog-backdrop fixed inset-0 z-50 flex items-start justify-center bg-black/13 p-4 pt-[10vh]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className={`dialog-card w-full ${width} overflow-hidden rounded-lg bg-surface-2 text-on-surface shadow-2xl`}>
        {title && (
          <div className="flex items-center justify-between px-6 pt-5 pb-2">
            <h2 className="text-xl font-medium">{title}</h2>
            <button onClick={onClose} className="rounded-lg p-1.5 text-on-variant hover:bg-surface-3" aria-label="סגור">
              <X size={20} />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-[52px] shrink-0 rounded-full border-2 transition-colors ${
        checked ? 'border-primary bg-primary' : 'border-outline bg-surface-3'
      }`}
    >
      <span
        className={`absolute top-1/2 -translate-y-1/2 rounded-full transition-all ${
          checked ? 'h-6 w-6 bg-on-primary' : 'h-4 w-4 bg-outline'
        }`}
        style={checked ? { left: 4 } : { left: 26 }}
      />
    </button>
  );
}

export function Select<T extends string | number>({
  value,
  options,
  onChange,
  className = '',
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => {
        const o = options.find((x) => String(x.value) === e.target.value);
        if (o) onChange(o.value);
      }}
      className={`rounded-lg border border-outline bg-surface px-3 py-2 text-sm text-on-surface outline-none focus:border-primary ${className}`}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Btn({
  children,
  onClick,
  variant = 'tonal',
  className = '',
  disabled,
  type = 'button',
  title,
  ariaLabel,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: 'filled' | 'tonal' | 'text' | 'outlined';
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
  title?: string;
  ariaLabel?: string;
}) {
  const styles = {
    filled: 'bg-primary text-on-primary hover:opacity-90',
    tonal: 'bg-sec-container text-on-sec-container hover:brightness-95',
    text: 'text-primary hover:bg-surface-3',
    outlined: 'border border-outline text-primary hover:bg-surface-3',
  }[variant];
  return (
    <Otip
      type={type}
      disabled={disabled}
      onClick={onClick}
      label={title}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-medium transition disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </Otip>
  );
}

// כפתור אייקון (BarButton.icon): מינימום 40×40, פינות 8, אייקון 20,
// לא נבחר = onSurfaceVariant + ריחוף 8% onSurface, נבחר = מילוי 12% onSurface
// עם onSecondaryContainer (AppSurfaces.barButtonSelected)
export function IconBtn({
  children,
  onClick,
  title,
  active,
  className = '',
}: {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  active?: boolean;
  className?: string;
}) {
  return (
    <Otip
      onClick={onClick}
      label={title}
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg transition ${
        active ? 'bg-bar-selected text-on-sec-container' : 'text-on-variant hover:bg-hover'
      } ${className}`}
    >
      {children}
    </Otip>
  );
}

export function EmptyState({ icon, title, hint, children }: { icon: ReactNode; title: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-on-variant">
      <div className="opacity-60">{icon}</div>
      <div className="text-lg text-on-surface">{title}</div>
      {hint && <div className="max-w-sm text-sm">{hint}</div>}
      {children}
    </div>
  );
}
