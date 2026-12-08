import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Reports } from '../lib/api';
import { useSession } from '../lib/session';
import { AreaChart, BarList, DonutChart, HourStrip } from '../components/charts';
import { Avatar, Badge, EmptyState, PageHeader, SectionHeader, SkeletonRows, StatCard } from '../components/ui';
import { Icon } from '../components/icons';
import { channelMeta, faNum, relativeTime } from '../lib/utils';

const CHANNEL_COLORS: Record<string, string> = {
  telegram: '#0ea5e9', bale: '#10b981', soroush: '#f97316', eitaa: '#f59e0b',
  rubika: '#8b5cf6', whatsapp: '#16a34a', instagram: '#ec4899', webchat: '#64748b',
};

export default function Dashboard() {
  const { org, user } = useSession();
  const [stats, setStats] = useState<any>(null);
  const [report, setReport] = useState<Reports | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!org) return;
    setStats(null);
    setError('');
    Promise.all([api.stats(org.org_id), api.reports(org.org_id, 14)])
      .then(([s, r]) => { setStats(s); setReport(r); })
      .catch((e) => setError(e.message));
  }, [org?.org_id]);

  if (error) return <div className="p-6 text-sm text-rose-600">{error}</div>;

  if (!stats || !report) {
    return (
      <div className="mx-auto max-w-7xl space-y-4 p-4 lg:p-6">
        <div className="skeleton h-8 w-56" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-24" />)}
        </div>
        <div className="skeleton h-72" />
      </div>
    );
  }

  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'شب‌ به‌خیر' : hour < 12 ? 'صبح‌ به‌خیر' : hour < 17 ? 'وقت‌ به‌خیر' : 'شب‌ به‌خیر';
  const dailyLabels = report.daily.map((d) => d.day.slice(5).replace('-', '/'));
  const inboundSeries = report.daily.map((d) => d.inbound);
  const outboundSeries = report.daily.map((d) => d.outbound);

  const channelDonut = stats.byChannel
    .filter((c: any) => c.conversations > 0)
    .map((c: any) => ({ label: channelMeta(c.type).label, value: c.conversations, color: CHANNEL_COLORS[c.type] || '#94a3b8' }));

  const avgResponseText = report.avgResponseSeconds === null
    ? '—'
    : report.avgResponseSeconds < 60
      ? `${faNum(report.avgResponseSeconds)} ثانیه`
      : report.avgResponseSeconds < 3600
        ? `${faNum(Math.round(report.avgResponseSeconds / 60))} دقیقه`
        : `${faNum(Math.round(report.avgResponseSeconds / 3600))} ساعت`;

  const resolutionRate = report.totals.openConversations + report.totals.closedConversations > 0
    ? Math.round((report.totals.closedConversations / (report.totals.openConversations + report.totals.closedConversations)) * 100)
    : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 lg:p-6">
      {/* hero */}
      <div className="relative overflow-hidden rounded-2xl border border-brand-100 bg-gradient-to-l from-brand-600 via-brand-600 to-brand-500 p-5 text-white shadow-lg shadow-brand-600/20 dark:border-brand-500/20">
        <div className="mesh absolute inset-0 opacity-70" />
        <div className="grid-bg absolute inset-0 opacity-40" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] backdrop-blur"> {org?.org_name} </span>
              <span className="text-[10px] text-white/70">{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'full' }).format(new Date())}</span>
            </div>
            <h1 className="mt-2 text-xl font-bold lg:text-2xl">{greeting}، {user?.name?.split(' ')[0]} 👋</h1>
            <p className="mt-1 max-w-lg text-[11px] leading-6 text-white/80">
              {stats.unread > 0
                ? `${faNum(stats.unread)} پیام خوانده‌نشده در ${faNum(stats.openConversations)} گفتگوی باز منتظر شماست.`
                : 'همه پیام‌ها بررسی شده‌اند. عملکرد تیم عالی است!'}
            </p>
          </div>
          <div className="flex gap-2">
            <Link to="/inbox" className="btn bg-white text-brand-700 shadow-sm hover:bg-white/90">
              <Icon.inbox className="h-4 w-4" />
              صندوق ورودی
            </Link>
            <Link to="/reports" className="btn border border-white/25 bg-white/10 text-white backdrop-blur hover:bg-white/20">
              <Icon.reports className="h-4 w-4" />
              گزارش کامل
            </Link>
          </div>
        </div>
      </div>

      {/* KPI grid */}
      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="پیام امروز"
          value={faNum(stats.messagesToday)}
          icon={<Icon.chat className="h-4 w-4" />}
          tone="brand"
          spark={[...inboundSeries.slice(-7).map((v) => v + 0), stats.messagesToday]}
          hint={`${faNum(report.totals.inbound)} ورودی در ۱۴ روز`}
        />
        <StatCard
          label="گفتگوی باز"
          value={faNum(stats.openConversations)}
          icon={<Icon.inbox className="h-4 w-4" />}
          tone="green"
          hint={`${faNum(stats.unassigned)} بدون مسئول`}
        />
        <StatCard
          label="زمان پاسخ میانگین"
          value={avgResponseText}
          icon={<Icon.clock className="h-4 w-4" />}
          tone="amber"
          hint="از اولین پیام مشتری تا پاسخ"
        />
        <StatCard
          label="مخاطبین"
          value={faNum(stats.contacts)}
          icon={<Icon.contacts className="h-4 w-4" />}
          tone="violet"
          hint={`${faNum(report.totals.newContacts)} جدید در ۱۴ روز`}
        />
      </div>

      {/* charts row */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="card p-4 lg:col-span-2">
          <SectionHeader
            title="روند پیام‌ها"
            subtitle="۱۴ روز گذشته — مقایسه ورودی و خروجی"
            action={
              <div className="flex gap-1">
                <Badge tone="brand" dot>ورودی {faNum(report.totals.inbound)}</Badge>
                <Badge tone="green" dot>خروجی {faNum(report.totals.outbound)}</Badge>
              </div>
            }
          />
          {report.daily.length === 0 ? (
            <EmptyState icon={<Icon.reports className="h-6 w-6" />} title="هنوز پیامی ثبت نشده" description="پس از اتصال کانال و دریافت اولین پیام، نمودار اینجا نمایش داده می‌شود." compact />
          ) : (
            <AreaChart
              labels={dailyLabels}
              height={230}
              series={[
                { key: 'in', label: 'ورودی', color: '#3563ff', values: inboundSeries },
                { key: 'out', label: 'خروجی', color: '#10b981', values: outboundSeries },
              ]}
            />
          )}
        </div>

        <div className="card p-4">
          <SectionHeader title="سهم کانال‌ها" subtitle="تعداد گفتگو به تفکیک پیام‌رسان" />
          {channelDonut.length === 0 ? (
            <EmptyState
              icon={<Icon.channels className="h-6 w-6" />}
              title="کانالی وصل نیست"
              description="اولین پیام‌رسان را وصل کنید."
              compact
              action={<Link to="/channels" className="btn-primary btn-sm mt-1">افزودن کانال</Link>}
            />
          ) : (
            <DonutChart data={channelDonut} centerLabel="گفتگو" centerValue={faNum(stats.conversations)} />
          )}
        </div>
      </div>

      {/* secondary row */}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="card p-4">
          <SectionHeader title="ساعات پرترافیک" subtitle="پیام‌ها بر اساس ساعت روز" />
          {report.hourly.length === 0
            ? <EmptyState title="داده‌ای موجود نیست" compact />
            : <HourStrip values={report.hourly} />}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-white/[.06]">
            <div>
              <div className="text-[10px] text-slate-400">نرخ رسیدگی</div>
              <div className="text-base font-bold text-slate-800 num dark:text-white">{faNum(resolutionRate)}٪</div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">یادداشت داخلی</div>
              <div className="text-base font-bold text-slate-800 num dark:text-white">{faNum(report.totals.notes)}</div>
            </div>
          </div>
        </div>

        <div className="card p-4">
          <SectionHeader title="فعال‌ترین کارشناسان" subtitle="تعداد پیام ارسالی در ۱۴ روز" />
          {report.byAgent.length === 0 ? (
            <EmptyState title="هنوز پاسخی ارسال نشده" compact />
          ) : (
            <BarList
              max={Math.max(...report.byAgent.map((a) => a.messages))}
              items={report.byAgent.slice(0, 5).map((a) => ({
                label: a.name,
                value: a.messages,
                hint: `${faNum(a.conversations)} گفتگو`,
                color: '#3563ff',
              }))}
            />
          )}
        </div>

        <div className="card p-4">
          <SectionHeader title="برچسب‌های پرکاربرد" subtitle="دسته‌بندی گفتگوها" action={<Link to="/labels" className="text-[10px] text-brand-600 hover:underline">مدیریت</Link>} />
          {report.byLabel.filter((l) => l.conversations > 0).length === 0 ? (
            <EmptyState title="برچسبی استفاده نشده" description="گفتگوها را برچسب‌گذاری کنید." compact />
          ) : (
            <BarList
              items={report.byLabel
                .filter((l) => l.conversations > 0)
                .slice(0, 6)
                .map((l) => ({ label: l.name, value: l.conversations, color: l.color }))}
            />
          )}
        </div>
      </div>

      {/* recent conversations */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/[.06]">
          <div>
            <h2 className="text-sm font-bold text-slate-800 dark:text-white">آخرین گفتگوها</h2>
            <p className="mt-0.5 text-[10px] text-slate-400">جدیدترین مکالمات در همه کانال‌ها</p>
          </div>
          <Link to="/inbox" className="btn-soft btn-sm">
            مشاهده همه
            <Icon.chevronLeft className="h-3 w-3" />
          </Link>
        </div>
        {stats.recent.length === 0 ? (
          <EmptyState icon={<Icon.chat className="h-6 w-6" />} title="صندوق ورودی خالی است" description="پس از اتصال یک کانال، پیام‌های مشتریان اینجا نمایش داده می‌شوند." />
        ) : (
          <ul className="divide-y divide-slate-50 dark:divide-white/[.04]">
            {stats.recent.map((c: any) => {
              const meta = channelMeta(c.channel_type);
              return (
                <li key={c.id}>
                  <Link to="/inbox" className="table-row flex items-center gap-3 px-4 py-3">
                    <Avatar name={c.contact_name} id={c.id} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">{c.contact_name || 'بدون نام'}</span>
                        <span className={`grid h-4 w-4 place-items-center rounded text-[8px] text-white ${meta.color}`}>{meta.icon}</span>
                        {c.unread_count > 0 && <Badge tone="brand">{faNum(c.unread_count)}</Badge>}
                      </div>
                      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{c.last_message_preview || '—'}</div>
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
