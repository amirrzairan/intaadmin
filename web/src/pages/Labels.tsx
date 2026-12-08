import { useEffect, useState } from 'react';
import { api, type Label } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, EmptyState, Modal, PageHeader, SectionHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { faNum } from '../lib/utils';

const PRESET_COLORS = ['#3563ff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#0ea5e9', '#ec4899', '#64748b', '#14b8a6', '#f97316'];

export default function Labels() {
  const { org } = useSession();
  const orgId = org!.org_id;
  const canManage = ['owner', 'admin', 'agent'].includes(org?.role || '');

  const [labels, setLabels] = useState<Label[] | null>(null);
  const [editing, setEditing] = useState<Label | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', color: PRESET_COLORS[0], description: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const { labels: list } = await api.labels(orgId);
    setLabels(list);
  }

  useEffect(() => { void load(); }, [orgId]);

  function startCreate() {
    setEditing(null);
    setForm({ name: '', color: PRESET_COLORS[0], description: '' });
    setError('');
    setOpen(true);
  }

  function startEdit(label: Label) {
    setEditing(label);
    setForm({ name: label.name, color: label.color, description: label.description || '' });
    setError('');
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing) {
        await api.updateLabel(orgId, editing.id, form);
        setNotice('برچسب ویرایش شد.');
      } else {
        await api.createLabel(orgId, form);
        setNotice('برچسب ساخته شد.');
      }
      setOpen(false);
      await load();
      setTimeout(() => setNotice(''), 2500);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(label: Label) {
    if (!window.confirm(`برچسب «${label.name}» حذف شود؟ از ${faNum(label.usage_count || 0)} گفتگو برداشته می‌شود.`)) return;
    await api.deleteLabel(orgId, label.id);
    await load();
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="سیستم برچسب‌گذاری"
        subtitle="گفتگوها را دسته‌بندی و مارک‌گذاری کنید تا تیم سریع‌تر اولویت‌ها را تشخیص دهد."
        actions={canManage && (
          <button className="btn-primary btn-sm" onClick={startCreate}>
            <Icon.plus className="h-4 w-4" />
            برچسب جدید
          </button>
        )}
      />

      {notice && <Alert tone="success">{notice}</Alert>}

      {!labels ? (
        <Spinner />
      ) : labels.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Icon.labels className="h-6 w-6" />}
            title="هنوز برچسبی نساخته‌اید"
            description="با برچسب‌هایی مثل «فوری»، «شکایت» یا «مشتری VIP» می‌توانید گفتگوها را اولویت‌بندی کنید."
            action={canManage && <button className="btn-primary btn-sm mt-2" onClick={startCreate}>ساخت اولین برچسب</button>}
          />
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {labels.map((label) => (
            <div key={label.id} className="card group relative overflow-hidden p-3.5">
              <div className="absolute inset-y-0 right-0 w-1" style={{ background: label.color }} />
              <div className="flex items-start justify-between gap-2 pr-1">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: label.color }} />
                    <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{label.name}</span>
                  </div>
                  {label.description && (
                    <p className="mt-1 line-clamp-2 text-[10px] leading-5 text-slate-400">{label.description}</p>
                  )}
                  <div className="mt-2 text-[10px] text-slate-400">
                    استفاده‌شده در <span className="num font-semibold text-slate-600 dark:text-slate-300">{faNum(label.usage_count || 0)}</span> گفتگو
                  </div>
                </div>
                {canManage && (
                  <div className="flex shrink-0 gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10" onClick={() => startEdit(label)} title="ویرایش">
                      <Icon.note className="h-3.5 w-3.5" />
                    </button>
                    <button className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15" onClick={() => remove(label)} title="حذف">
                      <Icon.trash className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card p-4">
        <SectionHeader title="چطور از برچسب‌ها استفاده کنم؟" />
        <ul className="space-y-1.5 text-[11px] leading-6 text-slate-500 dark:text-slate-400">
          <li className="flex gap-2"><span className="text-brand-500">۱.</span> در صفحه «صندوق ورودی»، یک گفتگو را باز کنید.</li>
          <li className="flex gap-2"><span className="text-brand-500">۲.</span> از نوار بالای گفتگو، دکمه برچسب‌گذاری را بزنید و برچسب‌ها را انتخاب کنید.</li>
          <li className="flex gap-2"><span className="text-brand-500">۳.</span> از فیلتر برچسب در لیست گفتگوها برای دیدن دسته‌های خاص استفاده کنید.</li>
        </ul>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'ویرایش برچسب' : 'برچسب جدید'}
        description="نام و رنگ برچسب را انتخاب کنید"
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setOpen(false)}>انصراف</button>
            <button className="btn-primary btn-sm" onClick={save} disabled={busy}>
              {busy ? '...' : editing ? 'ذخیره تغییرات' : 'ساخت برچسب'}
            </button>
          </>
        }
      >
        <form onSubmit={save} className="space-y-3">
          <div>
            <label className="label">نام برچسب</label>
            <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="مثلاً فوری" required />
          </div>
          <div>
            <label className="label">رنگ</label>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm({ ...form, color })}
                  className={`h-7 w-7 rounded-lg transition ring-offset-2 dark:ring-offset-ink-700 ${
                    form.color === color ? 'ring-2 ring-slate-400 scale-105' : 'hover:scale-105'
                  }`}
                  style={{ background: color }}
                  aria-label={color}
                />
              ))}
              <input
                type="color"
                value={form.color}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
                className="h-7 w-9 cursor-pointer rounded-lg border border-slate-200 bg-transparent p-0.5 dark:border-white/10"
                title="رنگ دلخواه"
              />
            </div>
          </div>
          <div>
            <label className="label">توضیح (اختیاری)</label>
            <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="این برچسب برای چه مواردی است؟" />
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 dark:bg-white/[.04]">
            <span className="text-[10px] text-slate-400">پیش‌نمایش:</span>
            <span
              className="badge text-[11px] font-semibold"
              style={{ background: `${form.color}1a`, color: form.color }}
            >
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: form.color }} />
              {form.name || 'نام برچسب'}
            </span>
          </div>
          {error && <Alert>{error}</Alert>}
        </form>
      </Modal>
    </div>
  );
}
