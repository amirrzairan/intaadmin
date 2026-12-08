import { useEffect, useState } from 'react';
import { api, type Channel, type ChannelType } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, CopyField, EmptyState, Modal, PageHeader, SectionHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { channelMeta, formatDate } from '../lib/utils';

const STATUS_META: Record<string, { label: string; tone: 'green' | 'rose' | 'slate' | 'amber' }> = {
  connected: { label: 'متصل', tone: 'green' },
  configured: { label: 'تنظیم‌شده', tone: 'slate' },
  error: { label: 'خطا', tone: 'rose' },
  disabled: { label: 'غیرفعال', tone: 'amber' },
  new: { label: 'جدید', tone: 'slate' },
};

export default function Channels() {
  const { org } = useSession();
  const orgId = org!.org_id;
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [types, setTypes] = useState<ChannelType[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [open, setOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ChannelType | null>(null);
  const [name, setName] = useState('');
  const [creds, setCreds] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [testResult, setTestResult] = useState<Record<number, { ok: boolean; text: string }>>({});
  const [editing, setEditing] = useState<Channel | null>(null);

  async function load() {
    const [ch, tp] = await Promise.all([api.channels(orgId), api.channelTypes()]);
    setChannels(ch.channels);
    setCanManage(ch.canManage);
    setTypes(tp.types);
  }

  useEffect(() => { void load(); }, [orgId]);

  function startAdd(type: ChannelType) {
    setSelectedType(type);
    setEditing(null);
    setName(type.label);
    setCreds({});
    setError('');
    setOpen(true);
  }

  function startEdit(channel: Channel) {
    setSelectedType(types.find((t) => t.type === channel.type) || null);
    setEditing(channel);
    setName(channel.name);
    setCreds({});
    setError('');
    setOpen(true);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedType) return;
    setBusy(true);
    setError('');
    try {
      if (editing) await api.updateChannel(orgId, editing.id, { name, credentials: creds });
      else await api.createChannel(orgId, { type: selectedType.type, name, credentials: creds });
      setOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function test(channel: Channel) {
    setTestResult((r) => ({ ...r, [channel.id]: { ok: true, text: 'در حال تست...' } }));
    try {
      const res = await api.testChannel(orgId, channel.id, '');
      setTestResult((r) => ({ ...r, [channel.id]: { ok: true, text: res.message } }));
    } catch (err: any) {
      setTestResult((r) => ({ ...r, [channel.id]: { ok: false, text: err.message } }));
    }
  }

  async function remove(channel: Channel) {
    if (!window.confirm(`کانال «${channel.name}» حذف شود؟ تمام گفتگوهای آن نیز حذف می‌شود.`)) return;
    await api.deleteChannel(orgId, channel.id);
    await load();
  }

  const connectedCount = channels?.filter((c) => c.status === 'connected').length || 0;

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="کانال‌های پیام‌رسان"
        subtitle="هر پیام‌رسان یا حساب را جداگانه وصل کنید؛ تنظیمات و توکن‌ها به‌صورت رمزنگاری‌شده و مستقل برای همین سازمان نگه‌داری می‌شوند."
        actions={
          <div className="flex items-center gap-2">
            <Badge tone={connectedCount > 0 ? 'green' : 'slate'} dot>
              {connectedCount} کانال متصل
            </Badge>
          </div>
        }
      />

      {/* channel type gallery */}
      <div className="card p-4">
        <SectionHeader title="افزودن کانال جدید" subtitle="نوع پیام‌رسان را انتخاب کنید" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {types.map((t) => {
            const meta = channelMeta(t.type);
            const used = channels?.filter((c) => c.type === t.type).length || 0;
            return (
              <button
                key={t.type}
                onClick={() => (canManage ? startAdd(t) : undefined)}
                disabled={!canManage}
                className="group relative flex flex-col items-start gap-2 overflow-hidden rounded-xl border border-slate-200 p-3 text-right transition
                           hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-50
                           dark:border-white/[.08] dark:hover:border-brand-500/40"
              >
                <span className={`grid h-9 w-9 place-items-center rounded-xl text-base text-white shadow-sm ${meta.color}`}>{meta.icon}</span>
                <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">{t.label}</span>
                {used > 0 && (
                  <span className="absolute left-2 top-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-500 dark:bg-white/10 dark:text-slate-300">
                    {used} فعال
                  </span>
                )}
                <span className="absolute bottom-2 left-2 text-slate-300 opacity-0 transition group-hover:opacity-100">
                  <Icon.plus className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
          {types.length === 0 && <div className="col-span-2 text-xs text-slate-400 sm:col-span-4">در حال بارگذاری...</div>}
        </div>
        {!canManage && (
          <div className="mt-3">
            <Alert tone="warning">برای افزودن کانال، نقش شما باید «مدیر» یا «مالک» باشد.</Alert>
          </div>
        )}
      </div>

      {/* connected */}
      {!channels ? (
        <Spinner />
      ) : channels.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Icon.channels className="h-6 w-6" />}
            title="هنوز کانالی وصل نیست"
            description="از کارت‌های بالا یکی از پیام‌رسان‌ها را انتخاب کنید تا پیام‌های مشتریان در صندوق ورودی ظاهر شود."
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {channels.map((ch) => {
            const meta = channelMeta(ch.type);
            const typeDef = types.find((t) => t.type === ch.type);
            const status = STATUS_META[ch.status] || STATUS_META.new;
            const result = testResult[ch.id];
            return (
              <div key={ch.id} className="card-hover p-4">
                <div className="flex items-start gap-3">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-lg text-white shadow-sm ${meta.color}`}>
                    {meta.icon}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-slate-900 dark:text-white">{ch.name}</span>
                      <Badge tone={status.tone} dot>{status.label}</Badge>
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-400">{meta.label} · افزوده‌شده {formatDate(ch.createdAt)}</div>
                  </div>
                  {canManage && (
                    <div className="flex shrink-0 gap-0.5">
                      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10" onClick={() => startEdit(ch)} title="تنظیمات">
                        <Icon.settings className="h-3.5 w-3.5" />
                      </button>
                      <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15" onClick={() => remove(ch)} title="حذف">
                        <Icon.trash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {ch.lastError && (
                  <div className="mt-2.5">
                    <Alert tone="error">{ch.lastError}</Alert>
                  </div>
                )}

                {canManage && typeDef && (
                  <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/[.03]">
                    <CopyField label="آدرس وبهوک این کانال" value={`${window.location.origin}/webhook/${ch.type}/${ch.id}`} />
                    <p className="text-[10px] leading-5 text-slate-500 dark:text-slate-400">{typeDef.webhookHint}</p>
                  </div>
                )}

                {result && (
                  <div className={`mt-2 rounded-lg px-2.5 py-1.5 text-[10px] ${result.ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300' : 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300'}`}>
                    {result.text}
                  </div>
                )}

                {canManage && (
                  <div className="mt-2.5 flex gap-1.5 border-t border-slate-100 pt-2.5 dark:border-white/[.06]">
                    <button className="btn-ghost btn-sm" onClick={() => test(ch)}>
                      <Icon.bolt className="h-3.5 w-3.5" />
                      تست اتصال
                    </button>
                    <button className="btn-ghost btn-sm" onClick={() => startEdit(ch)}>تنظیمات پیشرفته</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={`${editing ? 'ویرایش' : 'افزودن'} کانال ${selectedType?.label || ''}`}
        description="توکن‌ها با AES-256-GCM رمزنگاری می‌شوند"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>انصراف</button>
            <button type="submit" form="channel-form" className="btn-primary btn-sm" disabled={busy}>
              {busy ? 'در حال ذخیره...' : 'ذخیره کانال'}
            </button>
          </>
        }
      >
        <form id="channel-form" onSubmit={submit} className="space-y-3">
          <div>
            <label className="label">نام نمایشی کانال</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          {selectedType?.fields.map((f) => (
            <div key={f.key}>
              <label className="label">
                {f.label} {f.required && <span className="text-rose-500">*</span>}
              </label>
              <input
                className="input font-mono text-xs"
                dir="ltr"
                type={f.secret ? 'password' : 'text'}
                placeholder={editing?.credentials?.[f.key] ? 'برای تغییر مقدار جدید وارد کنید' : f.placeholder || ''}
                required={f.required && !editing}
                value={creds[f.key] || ''}
                onChange={(e) => setCreds((c) => ({ ...c, [f.key]: e.target.value }))}
              />
              {f.help && <div className="mt-1 text-[10px] text-slate-400">{f.help}</div>}
            </div>
          ))}
          {selectedType && (
            <div className="rounded-xl border border-brand-100 bg-brand-50 p-2.5 text-[10px] leading-6 text-brand-800 dark:border-brand-500/20 dark:bg-brand-500/10 dark:text-brand-200">
              <strong>راهنمای اتصال:</strong> {selectedType.webhookHint}
            </div>
          )}
          {error && <Alert>{error}</Alert>}
        </form>
      </Modal>
    </div>
  );
}
