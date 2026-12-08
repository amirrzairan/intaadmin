import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, Badge, EmptyState, Spinner } from '../components/ui';
import { channelMeta, faNum, relativeTime } from '../lib/utils';

type Stats = {
  channels: number;
  activeChannels: number;
  contacts: number;
  conversations: number;
  openConversations: number;
  unread: number;
  messagesToday: number;
  members: number;
  unassigned: number;
  byChannel: { type: string; conversations: number }[];
  daily: { day: string; total: number; inbound: number; outbound: number }[];
  recent: any[];
};

export default function Dashboard() {
  const { org, user } = useSession();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!org) return;
    setStats(null);
    api.stats(org.org_id).then(setStats).catch((e) => setError(e.message));
  }, [org?.org_id]);

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>;
  if (!stats) return <Spinner label="در حال دریافت آمار..." />;

  const maxDaily = Math.max(1, ...stats.daily.map((d) => d.total));
  const cards = [
    { label: 'پیام امروز', value: stats.messagesToday, icon: '📨', tone: 'text-brand-600', bg: 'bg-brand-50' },
    { label: 'گفتگوی باز', value: stats.openConversations, icon: '💬', tone: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'پیام خوانده‌نشده', value: stats.unread, icon: '🔔', tone: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'مخاطبین', value: stats.contacts, icon: '👥', tone: 'text-violet-600', bg: 'bg-violet-50' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            سلام {user?.name?.split(' ')[0]} 👋
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            نمای کلی «{org?.org_name}» — {faNum(stats.channels)} کانال متصل، {faNum(stats.members)} عضو تیم
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/inbox" className="btn-primary btn-sm">رفتن به صندوق ورودی</Link>
          <Link to="/channels" className="btn-ghost btn-sm">افزودن کانال</Link>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="card p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[11px] text-slate-500">{c.label}</div>
                <div className={`mt-1 text-2xl font-bold num ${c.tone}`}>{faNum(c.value)}</div>
              </div>
              <div className={`grid h-9 w-9 place-items-center rounded-lg text-base ${c.bg}`}>{c.icon}</div>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Chart */}
        <div className="card p-4 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">فعالیت ۱۴ روز گذشته</h2>
            <div className="flex items-center gap-3 text-[10px] text-slate-500">
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-brand-500" /> ورودی</span>
              <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-emerald-400" /> خروجی</span>
            </div>
          </div>
          {stats.daily.length === 0 ? (
            <EmptyState icon="📈" title="هنوز پیامی ثبت نشده" description="پس از اتصال کانال و دریافت اولین پیام، نمودار اینجا نمایش داده می‌شود." />
          ) : (
            <div className="flex h-44 items-end gap-1.5">
              {stats.daily.map((d) => (
                <div key={d.day} className="group relative flex flex-1 flex-col items-center gap-1">
                  <div className="flex w-full flex-col justify-end gap-0.5" style={{ height: '150px' }}>
                    <div className="w-full rounded-t bg-brand-500" style={{ height: `${(d.inbound / maxDaily) * 100}%`, minHeight: d.inbound ? 3 : 0 }} />
                    <div className="w-full rounded-b bg-emerald-400" style={{ height: `${(d.outbound / maxDaily) * 100}%`, minHeight: d.outbound ? 3 : 0 }} />
                  </div>
                  <span className="text-[9px] text-slate-400">{d.day.slice(5)}</span>
                  <div className="pointer-events-none absolute -top-7 z-10 hidden rounded bg-slate-900 px-2 py-1 text-[10px] text-white group-hover:block">
                    {faNum(d.total)} پیام
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Channels breakdown */}
        <div className="card p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">گفتگو بر اساس کانال</h2>
          {stats.byChannel.length === 0 ? (
            <EmptyState icon="🔌" title="کانالی اضافه نشده" description="از صفحه کانال‌ها اولین پیام‌رسان را وصل کنید." action={<Link to="/channels" className="btn-primary btn-sm mt-2">افزودن کانال</Link>} />
          ) : (
            <div className="space-y-2.5">
              {stats.byChannel.map((c) => {
                const meta = channelMeta(c.type);
                const pct = stats.conversations ? Math.round((c.conversations / Math.max(1, stats.conversations)) * 100) : 0;
                return (
                  <div key={c.type}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="flex items-center gap-1.5 text-slate-600">{meta.icon} {meta.label}</span>
                      <span className="num text-slate-400">{faNum(c.conversations)}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${meta.color}`} style={{ width: `${Math.max(pct, 3)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-[11px]">
            <div className="flex justify-between text-slate-500"><span>کانال‌های فعال</span><span className="num">{faNum(stats.activeChannels)} از {faNum(stats.channels)}</span></div>
            <div className="flex justify-between text-slate-500"><span>گفتگوی بدون مسئول</span><span className="num">{faNum(stats.unassigned)}</span></div>
          </div>
        </div>
      </div>

      {/* Recent conversations */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-800">آخرین گفتگوها</h2>
          <Link to="/inbox" className="text-[11px] font-medium text-brand-600 hover:underline">مشاهده همه</Link>
        </div>
        {stats.recent.length === 0 ? (
          <EmptyState icon="💬" title="صندوق ورودی خالی است" description="پس از اتصال یک کانال، پیام‌های مشتریان اینجا نمایش داده می‌شوند." />
        ) : (
          <ul className="divide-y divide-slate-50">
            {stats.recent.map((c) => {
              const meta = channelMeta(c.channel_type);
              return (
                <li key={c.id}>
                  <Link to="/inbox" className="flex items-center gap-3 px-4 py-2.5 transition hover:bg-slate-50">
                    <Avatar name={c.contact_name} id={c.id} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-800">{c.contact_name || 'بدون نام'}</span>
                        <span className="text-[10px] text-slate-400">{meta.icon}</span>
                        {c.unread_count > 0 && <Badge tone="brand">{faNum(c.unread_count)} جدید</Badge>}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">{c.last_message_preview || '—'}</div>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-400">{relativeTime(c.last_message_at)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
