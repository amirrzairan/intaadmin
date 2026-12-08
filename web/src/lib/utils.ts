export const CHANNEL_META: Record<string, { label: string; color: string; icon: string }> = {
  telegram: { label: 'تلگرام', color: 'bg-sky-500', icon: '✈️' },
  bale: { label: 'بله', color: 'bg-emerald-500', icon: '🟢' },
  soroush: { label: 'سروش', color: 'bg-orange-500', icon: '🟠' },
  eitaa: { label: 'ایتا', color: 'bg-amber-500', icon: '🟡' },
  rubika: { label: 'روبیکا', color: 'bg-violet-500', icon: '🟣' },
  whatsapp: { label: 'واتساپ', color: 'bg-green-600', icon: '💬' },
  instagram: { label: 'اینستاگرام', color: 'bg-pink-600', icon: '📸' },
  webchat: { label: 'ویجت سایت', color: 'bg-slate-600', icon: '🌐' },
};

export function channelMeta(type: string) {
  return CHANNEL_META[type] || { label: type, color: 'bg-slate-400', icon: '💬' };
}

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

export function faNum(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '۰';
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)]);
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(date);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium' }).format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

export function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.floor((Date.now() - then) / 1000);
  if (diff < 60) return 'همین حالا';
  if (diff < 3600) return `${faNum(Math.floor(diff / 60))} دقیقه پیش`;
  if (diff < 86400) return `${faNum(Math.floor(diff / 3600))} ساعت پیش`;
  if (diff < 604800) return `${faNum(Math.floor(diff / 86400))} روز پیش`;
  return formatDate(iso);
}

export const ROLE_LABEL: Record<string, string> = {
  owner: 'مالک',
  admin: 'مدیر',
  agent: 'کارشناس',
  viewer: 'مشاهده‌گر',
};

export const STATUS_LABEL: Record<string, string> = {
  open: 'باز',
  pending: 'در انتظار',
  closed: 'بسته',
};

export function initials(name?: string | null): string {
  if (!name) return '؟';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[1][0]}`;
}

const AVATAR_COLORS = [
  'bg-brand-100 text-brand-700',
  'bg-emerald-100 text-emerald-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-violet-100 text-violet-700',
  'bg-sky-100 text-sky-700',
];

export function avatarColor(seed: string | number): string {
  const n = typeof seed === 'number' ? seed : Array.from(seed).reduce((a, c) => a + c.charCodeAt(0), 0);
  return AVATAR_COLORS[n % AVATAR_COLORS.length];
}

export function copy(text: string) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const el = document.createElement('textarea');
  el.value = text;
  document.body.appendChild(el);
  el.select();
  document.execCommand('copy');
  el.remove();
  return Promise.resolve();
}

/**
 * Base URL used for webhook/widget URLs.
 * Prefers the server-configured PUBLIC_URL (works behind proxies/CDNs) and
 * falls back to the browser origin.
 */
let cachedPublicBase: string | null = null;

export function getPublicBase(): string {
  if (cachedPublicBase !== null) return cachedPublicBase;
  cachedPublicBase = window.location.origin;
  fetch('/api/config')
    .then((r) => (r.ok ? r.json() : null))
    .then((cfg) => {
      if (cfg?.publicUrl) cachedPublicBase = cfg.publicUrl;
    })
    .catch(() => {});
  return cachedPublicBase;
}

export function webhookUrl(type: string, channelId: number | string): string {
  return `${getPublicBase()}/webhook/${type}/${channelId}`;
}

export function widgetScript(channelId: string = 'CHANNEL_ID', color = '#3563ff', title = 'پشتیبانی'): string {
  const base = getPublicBase();
  return `<script src="${base}/widget.js" data-channel="${channelId}" data-api="${base}" data-color="${color}" data-title="${title}" defer></script>`;
}
