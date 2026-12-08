import { useEffect, useState } from 'react';
import { api, type Channel, type ChannelType } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, CopyField, EmptyState, Modal, Spinner } from '../components/ui';
import { channelMeta, formatDate } from '../lib/utils';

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
  const [testResult, setTestResult] = useState<Record<number, string>>({});
  const [editing, setEditing] = useState<Channel | null>(null);

  async function load() {
    const [ch, tp] = await Promise.all([api.channels(orgId), api.channelTypes()]);
    setChannels(ch.channels);
    setCanManage(ch.canManage);
    setTypes(tp.types);
  }

  useEffect(() => {
    void load();
  }, [orgId]);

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
      if (editing) {
        await api.updateChannel(orgId, editing.id, { name, credentials: creds });
      } else {
        await api.createChannel(orgId, { type: selectedType.type, name, credentials: creds });
      }
      setOpen(false);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function test(channel: Channel) {
    setTestResult((r) => ({ ...r, [channel.id]: 'در حال تست...' }));
    try {
      const res = await api.testChannel(orgId, channel.id, '');
      setTestResult((r) => ({ ...r, [channel.id]: res.message }));
    } catch (err: any) {
      setTestResult((r) => ({ ...r, [channel.id]: err.message }));
    }
  }

  async function remove(channel: Channel) {
    if (!window.confirm(`کانال «${channel.name}» حذف شود؟ تمام گفتگوهای آن نیز حذف می‌شود.`)) return;
    await api.deleteChannel(orgId, channel.id);
    await load();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">کانال‌های پیام‌رسان</h1>
          <p className="mt-0.5 text-xs text-slate-500">هر پیام‌رسان یا حساب را جداگانه وصل کنید؛ تنظیماتش کاملاً از سایر سازمان‌ها جدا نگه‌داری می‌شود.</p>
        </div>
      </div>

      {/* Available types */}
      <div className="card p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">افزودن کانال جدید</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {types.map((t) => {
            const meta = channelMeta(t.type);
            return (
              <button
                key={t.type}
                onClick={() => (canManage ? startAdd(t) : undefined)}
                disabled={!canManage}
                className="flex items-center gap-2 rounded-xl border border-slate-200 p-2.5 text-right transition hover:border-brand-300 hover:bg-brand-50/50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm text-white ${meta.color}`}>{meta.icon}</span>
                <span className="text-[11px] font-medium text-slate-700">{t.label}</span>
              </button>
            );
          })}
          {types.length === 0 && <div className="text-xs text-slate-400">در حال بارگذاری...</div>}
        </div>
        {!canManage && <div className="mt-3 text-[11px] text-amber-600">برای افزودن کانال، نقش شما باید «مدیر» یا «مالک» باشد.</div>}
      </div>

      {/* Connected channels */}
      {!channels ? (
        <Spinner />
      ) : channels.length === 0 ? (
        <div className="card">
          <EmptyState icon="🔌" title="هنوز کانالی وصل نیست" description="از کارت‌های بالا یکی از پیام‌رسان‌ها را انتخاب کنید تا پیام‌های مشتریان در صندوق ورودی ظاهر شود." />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {channels.map((ch) => {
            const meta = channelMeta(ch.type);
            const typeDef = types.find((t) => t.type === ch.type);
            return (
              <div key={ch.id} className="card p-4">
                <div className="flex items-start gap-2.5">
                  <span className={`grid h-10 w-10 place-items-center rounded-xl text-base text-white ${meta.color}`}>{meta.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-900">{ch.name}</span>
                      <Badge tone={ch.status === 'connected' ? 'green' : ch.status === 'error' ? 'rose' : 'slate'}>
                        {ch.status === 'connected' ? 'متصل' : ch.status === 'error' ? 'خطا' : ch.status === 'configured' ? 'تنظیم‌شده' : 'جدید'}
                      </Badge>
                    </div>
                    <div className="text-[10px] text-slate-400">{meta.label} · افزوده‌شده {formatDate(ch.createdAt)}</div>
                  </div>
                </div>

                {ch.lastError && <div className="mt-2 rounded-md bg-rose-50 px-2 py-1 text-[10px] text-rose-700">{ch.lastError}</div>}

                {canManage && typeDef && (
                  <div className="mt-3 space-y-2">
                    <CopyField label="آدرس وبهوک این کانال" value={`${window.location.origin}/webhook/${ch.type}/${ch.id}`} />
                    <div className="text-[10px] leading-5 text-slate-500">{typeDef.webhookHint}</div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                  {canManage && (
                    <>
                      <button className="btn-ghost btn-sm" onClick={() => startEdit(ch)}>تنظیمات</button>
                      <button className="btn-ghost btn-sm" onClick={() => test(ch)}>تست اتصال</button>
                      <button className="btn-ghost btn-sm text-rose-600" onClick={() => remove(ch)}>حذف</button>
                    </>
                  )}
                  {testResult[ch.id] && <span className="self-center text-[10px] text-slate-500">{testResult[ch.id]}</span>}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={`${editing ? 'ویرایش' : 'افزودن'} کانال ${selectedType?.label || ''}`} wide>
        <form onSubmit={submit} className="space-y-3">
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
            <div className="rounded-lg bg-brand-50 p-2.5 text-[10px] leading-5 text-brand-800">
              <strong>راهنمای اتصال:</strong> {selectedType.webhookHint}
            </div>
          )}
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2 pt-1">
            <button type="submit" className="btn-primary flex-1" disabled={busy}>{busy ? 'در حال ذخیره...' : 'ذخیره کانال'}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>انصراف</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
