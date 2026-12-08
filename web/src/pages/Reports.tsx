import { useEffect, useState } from 'react';
import { api, type Reports as ReportsData } from '../lib/api';
import { useSession } from '../lib/session';
import { AreaChart, BarList, DonutChart, HourStrip } from '../components/charts';
import { Badge, EmptyState, PageHeader, SectionHeader, Spinner, StatCard } from '../components/ui';
import { Icon } from '../components/icons';
import { channelMeta, faNum } from '../lib/utils';

const RANGES = [
  { days: 7, label: '۷ روز' },
  { days: 14, label: '۱۴ روز' },
  { days: 30, label: '۳۰ روز' },
  { days: 90, label: '۹۰ روز' },
];

const CHANNEL_COLORS: Record<string, string> = {
  telegram: '#0ea5e9', bale: '#10b981', soroush: '#f97316', eitaa: '#f59e0b',
  rubika: '#8b5cf6', whatsapp: '#16a34a', instagram: '#ec4899', webchat: '#64748b',
};

export default function Reports() {
  const { org } = useSession();
  const orgId = org!.org_id;
  const [days, setDays] = useState(30);
  const [data, setData] = useState<ReportsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    api.reports(orgId, days)
      .then(setData)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [orgId, days]);

  async function doExport(kind: 'conversations' | 'contacts' | 'messages') {
    setExporting(kind);
    try { await api.exportCsv(orgId, kind); } catch (e: any) { setError(e.message); }
    finally { setExporting(''); }
  }

  if (loading && !data) return <Spinner label="در حال محاسبه گزارش‌ها..." />;
  if (error && !data) return <div className="p-6 text-sm text-rose-600">{error}</div>;
  if (!data) return null;

  const avgResponseText = data.avgResponseSeconds === null
    ? '—'
    : data.avgResponseSeconds < 60
      ? `${faNum(data.avgResponseSeconds)} ثانیه`
      : data.avgResponseSeconds < 3600
        ? `${faNum(Math.round(data.avgResponseSeconds / 60))} دقیقه`
        : `${faNum(Math.round(data.avgResponseSeconds / 3600))} ساعت`;

  const statusLabels: Record<string, string> = { open: 'باز', pending: 'در انتظار', closed: 'بسته' };
  const statusColors: Record<string, string> = { open: '#3563ff', pending: '#f59e0b', closed: '#94a3b8' };

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="گزارش‌ها و تحلیل"
        subtitle="عملکرد تیم، حجم پیام‌ها و کیفیت پاسخ‌دهی در یک نگاه"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-white/[.05]">
              {RANGES.map((r) => (
                <button
                  key={r.days}
                  onClick={() => setDays(r.days)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                    days === r.days ? 'bg-white text-slate-900 shadow-sm dark:bg-white/[.12] dark:text-white' : 'text-slate-500'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
            <button className="btn-ghost btn-sm" onClick={() => doExport('conversations')} disabled={!!exporting}>
              <Icon.download className="h-3.5 w-3.5" />
              {exporting === 'conversations' ? '...' : 'خروجی گفتگوها'}
            </button>
            <button className="btn-ghost btn-sm" onClick={() => doExport('contacts')} disabled={!!exporting}>
              <Icon.download className="h-3.5 w-3.5" />
              مخاطبین
            </button>
          </div>
        }
      />

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="پیام ورودی" value={faNum(data.totals.inbound)} icon={<Icon.inbox className="h-4 w-4" />} tone="brand" hint={`در ${faNum(days)} روز`} />
        <StatCard label="پیام خروجی" value={faNum(data.totals.outbound)} icon={<Icon.send className="h-4 w-4" />} tone="green" hint={`${faNum(data.totals.notes)} یادداشت داخلی`} />
        <StatCard label="زمان پاسخ میانگین" value={avgResponseText} icon={<Icon.clock className="h-4 w-4" />} tone="amber" />
        <StatCard label="مخاطبین جدید" value={faNum(data.totals.newContacts)} icon={<Icon.user className="h-4 w-4" />} tone="violet" hint={`${faNum(data.totals.newConversations)} گفتگوی جدید`} />
      </div>

      <div className="card p-4">
        <SectionHeader
          title="روند ارتباطات"
          subtitle={`مقایسه پیام‌های ورودی و خروجی در ${faNum(days)} روز گذشته`}
          action={
            <div className="flex gap-1">
              <Badge tone="brand" dot>ورودی</Badge>
              <Badge tone="green" dot>خروجی</Badge>
            </div>
          }
        />
        {data.daily.length === 0 ? (
          <EmptyState icon={<Icon.reports className="h-6 w-6" />} title="داده‌ای در این بازه نیست" description="بازه زمانی دیگری را امتحان کنید." compact />
        ) : (
          <AreaChart
            labels={data.daily.map((d) => d.day.slice(5).replace('-', '/'))}
            height={260}
            series={[
              { key: 'in', label: 'ورودی', color: '#3563ff', values: data.daily.map((d) => d.inbound) },
              { key: 'out', label: 'خروجی', color: '#10b981', values: data.daily.map((d) => d.outbound) },
            ]}
          />
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card p-4">
          <SectionHeader title="عملکرد کانال‌ها" subtitle="تعداد پیام و گفتگو به تفکیک پیام‌رسان" />
          {data.byChannel.length === 0 ? <EmptyState title="کانالی موجود نیست" compact /> : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-white/[.07]">
                    <th className="table-th">کانال</th>
                    <th className="table-th text-center">گفتگو</th>
                    <th className="table-th text-center">پیام</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-white/[.04]">
                  {data.byChannel.map((ch) => {
                    const meta = channelMeta(ch.type);
                    return (
                      <tr key={ch.id} className="table-row">
                        <td className="table-td">
                          <div className="flex items-center gap-2">
                            <span className={`grid h-6 w-6 place-items-center rounded-lg text-[10px] text-white ${meta.color}`}>{meta.icon}</span>
                            <div>
                              <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200">{meta.label}</div>
                              <div className="text-[9px] text-slate-400">{ch.name}</div>
                            </div>
                          </div>
                        </td>
                        <td className="table-td text-center num">{faNum(ch.conversations)}</td>
                        <td className="table-td text-center num">{faNum(ch.messages)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-4">
          <SectionHeader title="وضعیت گفتگوها" subtitle="توزیع فعلی صندوق ورودی" />
          {data.byStatus.length === 0 ? <EmptyState title="گفتگویی موجود نیست" compact /> : (
            <DonutChart
              data={data.byStatus.map((s) => ({
                label: statusLabels[s.status] || s.status,
                value: s.total,
                color: statusColors[s.status] || '#94a3b8',
              }))}
              centerLabel="گفتگو"
            />
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="card p-4">
          <SectionHeader title="فعال‌ترین کارشناسان" subtitle="پیام ارسالی" />
          {data.byAgent.length === 0 ? <EmptyState title="پاسخی ثبت نشده" compact /> : (
            <BarList
              max={Math.max(...data.byAgent.map((a) => a.messages))}
              items={data.byAgent.slice(0, 6).map((a) => ({
                label: a.name,
                value: a.messages,
                hint: `${faNum(a.conversations)} گفتگو`,
                color: '#3563ff',
              }))}
            />
          )}
        </div>

        <div className="card p-4">
          <SectionHeader title="برچسب‌های فعال" subtitle="گفتگوهای دسته‌بندی‌شده" />
          {data.byLabel.filter((l) => l.conversations > 0).length === 0 ? <EmptyState title="برچسبی استفاده نشده" compact /> : (
            <BarList
              items={data.byLabel.filter((l) => l.conversations > 0).slice(0, 6).map((l) => ({
                label: l.name,
                value: l.conversations,
                color: l.color,
              }))}
            />
          )}
        </div>

        <div className="card p-4">
          <SectionHeader title="پرگفتگوترین مخاطبین" subtitle="بر اساس پیام ورودی" />
          {data.topContacts.length === 0 ? <EmptyState title="داده‌ای نیست" compact /> : (
            <BarList
              max={Math.max(...data.topContacts.map((c) => c.messages))}
              items={data.topContacts.slice(0, 6).map((c) => ({
                label: c.name || c.username || c.phone || 'بدون نام',
                value: c.messages,
                color: '#8b5cf6',
              }))}
            />
          )}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="card p-4">
          <SectionHeader title="ساعات پرترافیک" subtitle="توزیع پیام‌ها در ۲۴ ساعت شبانه‌روز" />
          <HourStrip values={data.hourly} />
        </div>

        <div className="card p-4">
          <SectionHeader title="برچسب‌های مخاطبین" subtitle="محبوب‌ترین تگ‌های مشتریان" />
          {data.topTags.length === 0 ? <EmptyState title="تگی ثبت نشده" description="در صفحه مخاطبین می‌توانید برچسب اضافه کنید." compact /> : (
            <div className="flex flex-wrap gap-1.5">
              {data.topTags.map((t) => (
                <span key={t.name} className="chip cursor-default">
                  {t.name}
                  <span className="num text-[9px] text-slate-400">{faNum(t.count)}</span>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
