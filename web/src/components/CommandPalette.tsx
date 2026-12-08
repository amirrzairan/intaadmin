import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Icon } from './icons';
import { channelMeta, formatTime } from '../lib/utils';

type Results = {
  conversations: any[];
  contacts: any[];
  messages: any[];
};

const QUICK_LINKS = [
  { label: 'صندوق ورودی', icon: Icon.inbox, to: '/inbox' },
  { label: 'کانال‌ها', icon: Icon.channels, to: '/channels' },
  { label: 'گزارش‌ها', icon: Icon.reports, to: '/reports' },
  { label: 'برچسب‌ها', icon: Icon.labels, to: '/labels' },
  { label: 'مخاطبین', icon: Icon.contacts, to: '/contacts' },
  { label: 'کاربران و نقش‌ها', icon: Icon.team, to: '/team' },
];

export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { org } = useSession();
  const navigate = useNavigate();
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<Results>({ conversations: [], contacts: [], messages: [] });
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTerm('');
      setResults({ conversations: [], contacts: [], messages: [] });
      setActive(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !org) return;
    const q = term.trim();
    if (q.length < 2) {
      setResults({ conversations: [], contacts: [], messages: [] });
      return;
    }
    const timer = setTimeout(() => {
      api.search(org.org_id, q).then(setResults).catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [term, open, org?.org_id]);

  if (!open) return null;

  const flat = [
    ...results.conversations.map((c) => ({ kind: 'conv' as const, item: c })),
    ...results.contacts.map((c) => ({ kind: 'contact' as const, item: c })),
    ...results.messages.map((m) => ({ kind: 'msg' as const, item: m })),
  ];

  function go(index: number) {
    const target = flat[index];
    if (!target) return;
    if (target.kind === 'conv') navigate('/inbox');
    else if (target.kind === 'contact') navigate('/contacts');
    else navigate('/inbox');
    onClose();
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-slate-900/50 p-4 pt-[10vh] backdrop-blur-sm" onClick={onClose}>
      <div
        className="animate-slide-up w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-white/10 dark:bg-ink-700"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-white/[.07]">
          <Icon.search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={term}
            onChange={(e) => { setTerm(e.target.value); setActive(0); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, flat.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === 'Enter') go(active);
            }}
            placeholder="جستجو در گفتگوها، مخاطبین و متن پیام‌ها..."
            className="flex-1 bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[9px] text-slate-400 dark:border-white/10">ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2">
          {term.trim().length < 2 ? (
            <div>
              <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">دسترسی سریع</div>
              {QUICK_LINKS.map((link) => {
                const IconCmp = link.icon;
                return (
                  <button
                    key={link.to}
                    onClick={() => { navigate(link.to); onClose(); }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right text-[12px] text-slate-600 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10"
                  >
                    <IconCmp className="h-4 w-4 text-slate-400" />
                    {link.label}
                    <Icon.chevronLeft className="mr-auto h-3 w-3 text-slate-300" />
                  </button>
                );
              })}
            </div>
          ) : flat.length === 0 ? (
            <div className="py-10 text-center text-[11px] text-slate-400">نتیجه‌ای برای «{term}» پیدا نشد.</div>
          ) : (
            <>
              {results.conversations.length > 0 && (
                <>
                  <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">گفتگوها</div>
                  {results.conversations.map((c, i) => (
                    <button
                      key={`c-${c.id}`}
                      onClick={() => go(i)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right transition ${
                        active === i ? 'bg-brand-50 dark:bg-brand-500/15' : 'hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="text-sm">{channelMeta(c.channel_type).icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">{c.contact_name || 'بدون نام'}</div>
                        <div className="truncate text-[10px] text-slate-400">{c.last_message_preview}</div>
                      </div>
                    </button>
                  ))}
                </>
              )}

              {results.contacts.length > 0 && (
                <>
                  <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">مخاطبین</div>
                  {results.contacts.map((c, i) => (
                    <button
                      key={`p-${c.id}`}
                      onClick={() => go(results.conversations.length + i)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-right transition ${
                        active === results.conversations.length + i ? 'bg-brand-50 dark:bg-brand-500/15' : 'hover:bg-slate-100 dark:hover:bg-white/10'
                      }`}
                    >
                      <Icon.user className="h-4 w-4 text-slate-400" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[12px] font-medium text-slate-700 dark:text-slate-200">{c.name || 'بدون نام'}</div>
                        <div className="truncate text-[10px] text-slate-400" dir="ltr">{c.username ? `@${c.username}` : c.phone || c.email || ''}</div>
                      </div>
                    </button>
                  ))}
                </>
              )}

              {results.messages.length > 0 && (
                <>
                  <div className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">پیام‌ها</div>
                  {results.messages.map((m, i) => {
                    const idx = results.conversations.length + results.contacts.length + i;
                    return (
                      <button
                        key={`m-${m.id}`}
                        onClick={() => go(idx)}
                        className={`flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-right transition ${
                          active === idx ? 'bg-brand-50 dark:bg-brand-500/15' : 'hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <Icon.chat className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-[11px] text-slate-600 dark:text-slate-300">{m.body}</div>
                          <div className="mt-0.5 text-[9px] text-slate-400">{m.contact_name} · {formatTime(m.created_at)}</div>
                        </div>
                      </button>
                    );
                  })}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
