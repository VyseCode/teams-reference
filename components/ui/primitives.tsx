"use client";
import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { hueFor, initials } from "@/lib/domain/types";
import { IconX } from "@/components/icons";

type Variant = "primary" | "secondary" | "ghost" | "danger";
interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: Variant; size?: "sm" | "md" | "lg"; loading?: boolean; }
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "primary", size = "md", loading, className = "", children, disabled, ...rest }, ref) {
  const base = "inline-flex items-center justify-center gap-2 font-medium rounded-md transition-colors disabled:opacity-50 disabled:pointer-events-none select-none";
  const sizes = { sm: "h-8 px-3 text-[13px]", md: "h-9 px-4 text-sm", lg: "h-11 px-5 text-[15px]" };
  const variants: Record<Variant, string> = {
    primary: "bg-accent text-text-on-accent hover:bg-accent-hover",
    secondary: "bg-bg-panel text-text-primary border border-border-strong hover:bg-bg-hover",
    ghost: "text-text-primary hover:bg-bg-hover",
    danger: "bg-danger text-white hover:opacity-90",
  };
  return (
    <button ref={ref} className={`${base} ${sizes[size]} ${variants[variant]} ${className}`} disabled={disabled || loading} {...rest}>
      {loading ? <span className="ts-skeleton inline-block h-4 w-4 rounded-full" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { label: string; size?: number; }
export function IconButton({ label, size = 20, className = "", children, ...rest }: IconButtonProps) {
  return (
    <button type="button" aria-label={label} title={label} className={`inline-flex items-center justify-center rounded-md text-text-secondary hover:bg-bg-hover hover:text-text-primary transition-colors disabled:opacity-40 disabled:pointer-events-none ${className}`} style={{ width: Math.max(size + 12, 32), height: Math.max(size + 12, 32) }} {...rest}>
      {children}
    </button>
  );
}

interface FieldProps { label: string; htmlFor: string; hint?: string; error?: string; children: ReactNode; }
export function Field({ label, htmlFor, hint, error, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] font-semibold text-text-primary">{label}</label>
      {children}
      {error ? <p className="text-xs text-danger" role="alert">{error}</p> : hint ? <p className="text-xs text-text-muted">{hint}</p> : null}
    </div>
  );
}
const inputCls = "w-full h-9 rounded-md border border-border-strong bg-bg-input px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:bg-bg-panel transition-colors";
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className = "", ...rest }, ref) {
  return <input ref={ref} className={`${inputCls} ${className}`} {...rest} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className = "", ...rest }, ref) {
  return <textarea ref={ref} className={`w-full rounded-md border border-border-strong bg-bg-input px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:bg-bg-panel transition-colors resize-y ${className}`} {...rest} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className = "", children, ...rest }, ref) {
  return <select ref={ref} className={`${inputCls} ${className}`} {...rest}>{children}</select>;
});

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${checked ? "bg-accent" : "bg-border-strong"}`}>
      <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${checked ? "translate-x-[22px]" : "translate-x-[2px]"}`} />
    </button>
  );
}

const PRESENCE_COLORS: Record<string, string> = {
  available: "var(--presence-available)", busy: "var(--presence-busy)", dnd: "var(--presence-dnd)",
  away: "var(--presence-away)", offline: "var(--presence-offline)",
};
export function Avatar({ name, id, size = 32, presence, className = "" }: { name: string; id?: string; size?: number; presence?: string; className?: string }) {
  const hue = hueFor(id ?? name);
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white select-none ${className}`}
      style={{ width: size, height: size, background: `hsl(${hue} 45% 48%)`, fontSize: Math.max(10, Math.round(size * 0.36)) }} aria-hidden="true">
      {initials(name)}
      {presence ? (
        <span className="absolute bottom-0 right-0 rounded-full border-2 border-bg-panel"
          style={{ width: Math.max(9, size * 0.32), height: Math.max(9, size * 0.32), background: PRESENCE_COLORS[presence] ?? PRESENCE_COLORS.offline }}
          title={presence} />
      ) : null}
    </span>
  );
}

export function Badge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return <span className={`inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white ${className}`}>{count > 99 ? "99+" : count}</span>;
}
export function Pill({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: "neutral" | "accent" | "success" | "warning" | "danger"; className?: string }) {
  const tones = {
    neutral: "bg-bg-hover text-text-secondary border-border-subtle",
    accent: "bg-accent-soft text-accent border-transparent",
    success: "bg-success-soft text-success border-transparent",
    warning: "bg-warning-soft text-warning border-transparent",
    danger: "bg-danger-soft text-danger border-transparent",
  };
  return <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${tones[tone]} ${className}`}>{children}</span>;
}

export function Skeleton({ className = "" }: { className?: string }) { return <div className={`ts-skeleton ${className}`} aria-hidden="true" />; }
export function Spinner({ size = 18 }: { size?: number }) {
  return <span className="inline-block animate-spin rounded-full border-2 border-border-strong border-t-accent" style={{ width: size, height: size }} aria-hidden="true" />;
}
export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-12 text-center">
      <div className="text-text-muted">{icon}</div>
      <p className="text-[15px] font-semibold text-text-primary">{title}</p>
      {body ? <p className="max-w-sm text-sm text-text-secondary">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-10 text-center" role="alert">
      <p className="text-sm font-medium text-danger">{message}</p>
      {onRetry ? <Button variant="secondary" size="sm" onClick={onRetry}>Retry</Button> : null}
    </div>
  );
}
export function Divider({ className = "" }: { className?: string }) { return <hr className={`border-border-subtle ${className}`} />; }
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded border border-border-strong bg-bg-panel px-1.5 py-0.5 font-sans text-[11px] font-semibold text-text-secondary shadow-sm">{children}</kbd>;
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className={`ts-animate-pop relative w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[88vh] overflow-y-auto rounded-xl bg-bg-panel shadow-[var(--shadow-modal)]`}>
        <div className="sticky top-0 flex items-center justify-between border-b border-border-subtle bg-bg-panel px-5 py-3.5">
          <h2 className="text-base font-semibold text-text-primary">{title}</h2>
          <IconButton label="Close" onClick={onClose}><IconX size={18} /></IconButton>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

export interface ToastItem { id: number; kind: "success" | "error" | "info"; message: string; }
export function Toasts({ items, dismiss }: { items: ToastItem[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-80 flex-col gap-2" aria-live="polite" role="status">
      {items.map(t => (
        <div key={t.id} className={`ts-animate-in pointer-events-auto flex items-start gap-2 rounded-lg border px-3.5 py-3 shadow-[var(--shadow-menu)] ${
          t.kind === "error" ? "border-danger/30 bg-danger-soft text-danger" : t.kind === "success" ? "border-success/30 bg-success-soft text-text-primary" : "border-border-subtle bg-bg-panel text-text-primary"}`}>
          <p className="flex-1 text-sm">{t.message}</p>
          <button type="button" aria-label="Dismiss notification" onClick={() => dismiss(t.id)} className="text-text-muted hover:text-text-primary"><IconX size={15} /></button>
        </div>
      ))}
    </div>
  );
}

export function Menu({ open, children, align = "right", className = "" }: { open: boolean; children: ReactNode; align?: "left" | "right"; className?: string }) {
  if (!open) return null;
  return (
    <div className={`ts-animate-in absolute top-full z-40 mt-1 min-w-52 rounded-lg border border-border-subtle bg-bg-panel p-1 shadow-[var(--shadow-menu)] ${align === "right" ? "right-0" : "left-0"} ${className}`} role="menu">
      {children}
    </div>
  );
}
export function MenuItem({ children, onClick, danger, disabled }: { children: ReactNode; onClick?: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role="menuitem" disabled={disabled} onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors disabled:opacity-40 ${danger ? "text-danger hover:bg-danger-soft" : "text-text-primary hover:bg-bg-hover"}`}>
      {children}
    </button>
  );
}
export function Tabs({ tabs, active, onChange }: { tabs: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div className="flex gap-1 border-b border-border-subtle" role="tablist">
      {tabs.map(t => (
        <button key={t.id} type="button" role="tab" aria-selected={active === t.id} onClick={() => onChange(t.id)}
          className={`relative px-3 py-2 text-sm font-medium transition-colors ${active === t.id ? "text-accent" : "text-text-secondary hover:text-text-primary"}`}>
          {t.label}
          {active === t.id ? <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent" /> : null}
        </button>
      ))}
    </div>
  );
}
const COMPOSER_EMOJIS = ["👍", "❤️", "😂", "🎉", "👀", "🙏", "🚀", "💡", "🏆", "⭐", "🙌", "👋"];
export function EmojiPicker({ onPick }: { onPick: (emoji: string) => void }) {
  return (
    <span className="relative inline-flex">
      <Menu open align="left" className="bottom-full top-auto mb-1 w-auto">
        <span className="flex flex-wrap gap-0.5 p-1" role="menu" aria-label="Insert emoji">
          {COMPOSER_EMOJIS.map(e => (
            <button key={e} type="button" aria-label={`Insert ${e}`} onClick={() => onPick(e)}
              className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-bg-hover">{e}</button>
          ))}
        </span>
      </Menu>
    </span>
  );
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
