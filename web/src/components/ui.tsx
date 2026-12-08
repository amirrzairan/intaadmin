import { type ReactNode, useEffect, useState } from 'react';
import { avatarColor, initials } from '../lib/utils';
import { Icon } from './icons';
import { Sparkline } from './charts';

/* ---------- Avatar ---------- */
export function Avatar({
  name, id, size = 'md', ring, status,
}: {
  name?: string | null;
  id?: string | number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  status?: 'online' | 'offline';
}) {
  const sizes = {
    xs: 'h-6 w-6 text-[9px]',
    sm: 'h-8 w-8 text-[11px]',
    md: 'h-10 w-10 text-xs',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  };
  return (
    <div className="relative shrink-0">
      <div
        className={`flex items-center justify-center rounded-full font-semibold ${sizes[size]} ${avatarColor(id ?? name ?? '?')} ${
          ring ? 'ring-2 ring-white dark:ring-ink-700' : ''
        }`}
      >
        {initials(name)}
      </div>
      {status && (
        <span
          className={`absolute bottom-0 left-0 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-ink-700 ${
            status === 'online' ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        />
      )}
    </div>
  );
}

/* ---------- Badge ---------- */
export function Badge({
  children, tone = 'slate', dot,
}: {
  children: ReactNode;
  tone?: 'slate' | 'green' | 'amber' | 'rose' | 'brand' | 'violet' | 'sky';
  dot?: boolean;
}) {
  const tones: Record<string, string> = {
    slate: 'bg-slate-100 text-slate-600 dark:bg-white/[.07] dark:text-slate-300',
    green: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
    amber: 'bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
    rose: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
    brand: 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200',
    violet: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
    sky: 'bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
  };
  const dotColors: Record<string, string> = {
    slate: 'bg-slate-400', green: 'bg-emerald-500', amber: 'bg-amber-500',
    rose: 'bg-rose-500', brand: 'bg-brand-500', violet: 'bg-violet-500', sky: 'bg-sky-500',
  };
  return (
    <span className={`badge ${tones[tone]}`}>
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotColors[tone]}`} />}
      {children}
    </span>
  );
}

/* ---------- Spinner / Skeleton ---------- */
export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-12 text-xs text-slate-400">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600 dark:border-white/15 dark:border-t-brand-400" />
      {label || 'در حال بارگذاری...'}
    </div>
  );
}

export function SkeletonRows({ rows = 5, className = 'h-11' }: { rows?: number; className?: string }) {
  return (
    <div className="space-y-2 p-3">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`skeleton ${className}`} style={{ opacity: 1 - i * 0.12 }} />
      ))}
    </div>
  );
}

/* ---------- Empty state ---------- */
export function EmptyState({
  icon, title, description, action, compact,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-2 text-center ${compact ? 'px-4 py-8' : 'px-6 py-16'}`}>
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-white/[.06] dark:text-slate-500">
        {icon ?? <Icon.inbox className="h-6 w-6" />}
      </div>
      <div className="text-sm font-semibold text-slate-700 dark:text-slate-200">{title}</div>
      {description && <p className="max-w-sm text-[11px] leading-6 text-slate-400 dark:text-slate-500">{description}</p>}
      {action}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open, onClose, title, description, children, footer, size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    if (open) {
      document.addEventListener('keydown', onKey);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;
  const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className={`animate-slide-up my-8 w-full ${widths[size]} overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-ink-700`}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-white/[.07]">
          <div>
            <h3 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h3>
            {description && <p className="mt-0.5 text-[11px] text-slate-400">{description}</p>}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/10"
            aria-label="بستن"
          >
            <Icon.close className="h-4 w-4" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-white/[.07] dark:bg-white/[.02]">{footer}</div>}
      </div>
    </div>
  );
}

/* ---------- Alert ---------- */
export function Alert({ tone = 'error', children, onClose }: { tone?: 'error' | 'success' | 'info' | 'warning'; children: ReactNode; onClose?: () => void }) {
  const tones = {
    error: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/25 dark:bg-rose-500/10 dark:text-rose-300',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300',
    info: 'border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/25 dark:bg-brand-500/10 dark:text-brand-200',
    warning: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300',
  };
  return (
    <div className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] leading-6 ${tones[tone]}`}>
      <span className="mt-0.5 shrink-0">
        {tone === 'success' ? <Icon.check className="h-3.5 w-3.5" /> : tone === 'error' ? <Icon.close className="h-3.5 w-3.5" /> : <Icon.bell className="h-3.5 w-3.5" />}
      </span>
      <div className="flex-1">{children}</div>
      {onClose && (
        <button onClick={onClose} className="shrink-0 opacity-60 hover:opacity-100"><Icon.close className="h-3 w-3" /></button>
      )}
    </div>
  );
}

/* ---------- Copy field ---------- */
export function CopyField({ value, label, mono = true }: { value: string; label?: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      {label && <div className="label">{label}</div>}
      <div className="flex items-center gap-1.5">
        <input
          readOnly
          value={value}
          dir="ltr"
          className={`input h-9 flex-1 py-1 text-[11px] ${mono ? 'font-mono' : ''}`}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          type="button"
          className="btn-ghost btn-sm h-9 shrink-0"
          onClick={() => {
            navigator.clipboard?.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
        >
          {copied ? <Icon.check className="h-3.5 w-3.5 text-emerald-500" /> : <Icon.copy className="h-3.5 w-3.5" />}
          {copied ? 'کپی شد' : 'کپی'}
        </button>
      </div>
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs<T extends string>({
  tabs, value, onChange, variant = 'pill',
}: {
  tabs: { id: T; label: string; count?: number; icon?: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  variant?: 'pill' | 'underline';
}) {
  if (variant === 'underline') {
    return (
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 dark:border-white/[.07]">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={`relative whitespace-nowrap px-3 py-2.5 text-xs font-medium transition ${
              value === t.id
                ? 'text-brand-700 dark:text-brand-300'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {t.icon}
              {t.label}
              {t.count !== undefined && <span className="num rounded-full bg-slate-100 px-1.5 text-[9px] dark:bg-white/10">{t.count}</span>}
            </span>
            {value === t.id && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600 dark:bg-brand-400" />}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/[.05]">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => onChange(t.id)}
          className={`flex flex-1 items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
            value === t.id
              ? 'bg-white text-slate-900 shadow-sm dark:bg-white/[.12] dark:text-white'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
          }`}
        >
          {t.icon}
          {t.label}
          {t.count !== undefined && <span className="num text-[9px] opacity-60">({t.count})</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- Stat card ---------- */
export function StatCard({
  label, value, icon, tone = 'brand', trend, spark, suffix, hint,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  tone?: 'brand' | 'green' | 'amber' | 'violet' | 'rose' | 'sky';
  trend?: number | null;
  spark?: number[];
  suffix?: string;
  hint?: string;
}) {
  const tones: Record<string, { bg: string; text: string; line: string }> = {
    brand: { bg: 'bg-brand-50 dark:bg-brand-500/15', text: 'text-brand-600 dark:text-brand-300', line: '#3563ff' },
    green: { bg: 'bg-emerald-50 dark:bg-emerald-500/15', text: 'text-emerald-600 dark:text-emerald-300', line: '#10b981' },
    amber: { bg: 'bg-amber-50 dark:bg-amber-500/15', text: 'text-amber-600 dark:text-amber-300', line: '#f59e0b' },
    violet: { bg: 'bg-violet-50 dark:bg-violet-500/15', text: 'text-violet-600 dark:text-violet-300', line: '#8b5cf6' },
    rose: { bg: 'bg-rose-50 dark:bg-rose-500/15', text: 'text-rose-600 dark:text-rose-300', line: '#f43f5e' },
    sky: { bg: 'bg-sky-50 dark:bg-sky-500/15', text: 'text-sky-600 dark:text-sky-300', line: '#0ea5e9' },
  };
  const t = tones[tone];

  return (
    <div className="card-hover group relative overflow-hidden p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{label}</div>
          <div className="mt-1.5 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-slate-900 num dark:text-white">{value}</span>
            {suffix && <span className="text-[10px] text-slate-400">{suffix}</span>}
          </div>
          {(trend !== undefined && trend !== null) && (
            <div className={`mt-1 flex items-center gap-1 text-[10px] ${trend >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
              <span>{trend >= 0 ? '▲' : '▼'}</span>
              <span className="num">{Math.abs(trend)}٪</span>
              <span className="text-slate-400 dark:text-slate-500">نسبت به قبل</span>
            </div>
          )}
          {hint && <div className="mt-1 text-[10px] text-slate-400">{hint}</div>}
        </div>
        <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${t.bg} ${t.text}`}>{icon}</div>
      </div>
      {spark && spark.length > 1 && (
        <div className="pointer-events-none absolute -bottom-1 left-0 opacity-40 transition-opacity group-hover:opacity-70">
          <Sparkline values={spark} color={t.line} width={110} height={36} />
        </div>
      )}
    </div>
  );
}

/* ---------- Section header ---------- */
export function SectionHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-sm font-bold text-slate-800 dark:text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/* ---------- Page header ---------- */
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-lg font-bold text-slate-900 dark:text-white lg:text-xl">{title}</h1>
        {subtitle && <p className="mt-1 text-[11px] leading-6 text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Progress ---------- */
export function Progress({ value, tone = 'brand' }: { value: number; tone?: 'brand' | 'green' | 'amber' | 'rose' }) {
  const tones = { brand: 'bg-brand-500', green: 'bg-emerald-500', amber: 'bg-amber-500', rose: 'bg-rose-500' };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/[.08]">
      <div className={`h-full rounded-full transition-all duration-500 ${tones[tone]}`} style={{ width: `${Math.min(Math.max(value, 0), 100)}%` }} />
    </div>
  );
}

/* ---------- Danger zone wrapper ---------- */
export function DangerZone({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50/40 p-4 dark:border-rose-500/25 dark:bg-rose-500/[.06]">
      <div className="flex items-start gap-2.5">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" className="h-4 w-4" aria-hidden="true">
            <path d="M12 9v4M12 17h.01" />
            <path d="M10.3 3.9 2.5 17.4A1.9 1.9 0 0 0 4.2 20.3h15.6a1.9 1.9 0 0 0 1.7-2.9L13.7 3.9a1.9 1.9 0 0 0-3.4 0Z" />
          </svg>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold text-rose-800 dark:text-rose-200">{title}</div>
          <p className="mt-0.5 text-[11px] leading-5 text-rose-700/80 dark:text-rose-300/80">{description}</p>
          <div className="mt-3">{children}</div>
        </div>
      </div>
    </div>
  );
}
