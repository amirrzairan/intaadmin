import { useEffect, useMemo, useState } from 'react';
import { api, type Contact } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Avatar, Badge, EmptyState, Modal, PageHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { channelMeta, formatDate, relativeTime } from '../lib/utils';

export default function Contacts() {
  const { org } = useSession();
  const orgId = org!.org_id;
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', notes: '', tags: '' });
  const [error, setError] = useState('');
  const [view, setView] = useState<'table' | 'cards'>('table');
  const [blockedOnly, setBlockedOnly] = useState(false);

  async function load(q = '') {
    const { contacts: list } = await api.contacts(orgId, q ? { search: q } : {});
    setContacts(list);
  }

  useEffect(() => { void load(); }, [orgId]);

  useEffect(() => {
    const timer = setTimeout(() => load(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  function openEdit(c: Contact) {
    setEditing(c);
    setForm({
      name: c.name || '',
      phone: c.phone || '',
      email: c.email || '',
      notes: c.notes || '',
      tags: c.tags?.join(', ') || '',
    });
    setError('');
  }

  async function save() {
    if (!editing) return;
    try {
      await api.updateContact(orgId, editing.id, {
        name: form.name,
        phone: form.phone,
        email: form.email,
        notes: form.notes,
        tags: form.tags.split(',').map((t) => t.trim()).filter(Boolean),
      });
      setEditing(null);
      await load(search);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function toggleBlock(c: Contact) {
    await api.updateContact(orgId, c.id, { isBlocked: !c.is_blocked });
    await load(search);
  }

  const visible = useMemo(
    () => (contacts || []).filter((c) => (blockedOnly ? c.is_blocked : true)),
    [contacts, blockedOnly]
  );

  const allTags = useMemo(() => {
    const set = new Set<string>();
    (contacts || []).forEach((c) => c.tags.forEach((t) => set.add(t)));
    return Array.from(set).slice(0, 10);
  }, [contacts]);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="مخاطبین"
        subtitle="همه افرادی که از کانال‌های شما پیام داده‌اند، با برچسب، یادداشت و تاریخچه."
        actions={
          <div className="flex items-center gap-1.5">
            <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-white/[.05]">
              <button onClick={() => setView('table')} className={`rounded-lg px-2.5 py-1.5 text-[11px] ${view === 'table' ? 'bg-white shadow-sm dark:bg-white/[.12] dark:text-white' : 'text-slate-500'}`}>جدول</button>
              <button onClick={() => setView('cards')} className={`rounded-lg px-2.5 py-1.5 text-[11px] ${view === 'cards' ? 'bg-white shadow-sm dark:bg-white/[.12] dark:text-white' : 'text-slate-500'}`}>کارت</button>
            </div>
          </div>
        }
      />

      <div className="card p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Icon.search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
            <input
              className="input pr-9 text-xs"
              placeholder="جستجوی نام، شماره، ایمیل یا نام کاربری..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button
            onClick={() => setBlockedOnly((b) => !b)}
            className={`chip ${blockedOnly ? 'chip-active' : ''}`}
          >
            <Icon.shield className="h-3 w-3" />
            فقط مسدودها
          </button>
          {allTags.map((tag) => (
            <button key={tag} onClick={() => setSearch(tag)} className="chip">{tag}</button>
          ))}
        </div>
      </div>

      {!contacts ? (
        <Spinner />
      ) : visible.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={<Icon.contacts className="h-6 w-6" />}
            title="مخاطبی یافت نشد"
            description={search ? 'عبارت جستجو را تغییر دهید.' : 'به‌محض دریافت اولین پیام از هر کاربر، مخاطب به‌طور خودکار ساخته می‌شود.'}
          />
        </div>
      ) : view === 'table' ? (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px]">
              <thead className="bg-slate-50/80 dark:bg-white/[.03]">
                <tr>
                  <th className="table-th">مخاطب</th>
                  <th className="table-th">کانال</th>
                  <th className="table-th text-center">گفتگو</th>
                  <th className="table-th">برچسب‌ها</th>
                  <th className="table-th">آخرین فعالیت</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-white/[.04]">
                {visible.map((c) => {
                  const meta = channelMeta(c.channel_type);
                  return (
                    <tr key={c.id} className="table-row">
                      <td className="table-td">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={c.name} id={c.id} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {c.name || 'بدون نام'}
                              {c.is_blocked ? <Badge tone="rose">مسدود</Badge> : null}
                            </div>
                            <div className="truncate text-[10px] text-slate-400" dir="ltr">
                              {c.username ? `@${c.username}` : c.phone || c.email || '—'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="table-td">
                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                          <span className={`grid h-4 w-4 place-items-center rounded text-[8px] text-white ${meta.color}`}>{meta.icon}</span>
                          {c.channel_name}
                        </span>
                      </td>
                      <td className="table-td text-center text-xs num">{c.conversation_count}</td>
                      <td className="table-td">
                        <div className="flex flex-wrap gap-1">
                          {c.tags.length === 0
                            ? <span className="text-[10px] text-slate-300">—</span>
                            : c.tags.slice(0, 3).map((t) => <Badge key={t} tone="brand">{t}</Badge>)}
                          {c.tags.length > 3 && <span className="text-[9px] text-slate-400">+{c.tags.length - 3}</span>}
                        </div>
                      </td>
                      <td className="table-td text-[10px] text-slate-500">
                        {c.last_seen_at ? relativeTime(c.last_seen_at) : formatDate(c.created_at)}
                      </td>
                      <td className="table-td">
                        <div className="flex justify-end gap-0.5">
                          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10" onClick={() => openEdit(c)} title="ویرایش">
                            <Icon.note className="h-3.5 w-3.5" />
                          </button>
                          <button className="rounded-lg p-1.5 text-slate-400 hover:bg-amber-50 hover:text-amber-600 dark:hover:bg-amber-500/15" onClick={() => toggleBlock(c)} title={c.is_blocked ? 'رفع مسدودی' : 'مسدودسازی'}>
                            <Icon.shield className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((c) => {
            const meta = channelMeta(c.channel_type);
            return (
              <div key={c.id} className="card-hover p-3.5">
                <div className="flex items-start gap-2.5">
                  <Avatar name={c.name} id={c.id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">{c.name || 'بدون نام'}</span>
                      {c.is_blocked && <Badge tone="rose">مسدود</Badge>}
                    </div>
                    <div className="truncate text-[10px] text-slate-400" dir="ltr">{c.username ? `@${c.username}` : c.phone || '—'}</div>
                  </div>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded text-[9px] text-white ${meta.color}`}>{meta.icon}</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {c.tags.length === 0 ? <span className="text-[10px] text-slate-300">بدون برچسب</span> : c.tags.map((t) => <Badge key={t} tone="brand">{t}</Badge>)}
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-[10px] text-slate-400 dark:border-white/[.06]">
                  <span>{c.conversation_count} گفتگو</span>
                  <div className="flex gap-0.5">
                    <button className="rounded-lg p-1 text-slate-400 hover:text-slate-700" onClick={() => openEdit(c)}><Icon.note className="h-3.5 w-3.5" /></button>
                    <button className="rounded-lg p-1 text-slate-400 hover:text-amber-600" onClick={() => toggleBlock(c)}><Icon.shield className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="ویرایش مخاطب"
        description={editing?.username ? `@${editing.username}` : undefined}
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setEditing(null)}>انصراف</button>
            <button className="btn-primary btn-sm" onClick={save}>ذخیره تغییرات</button>
          </>
        }
      >
        <div className="space-y-3">
          <div><label className="label">نام</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">شماره تماس</label><input className="input" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="label">ایمیل</label><input className="input" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          </div>
          <div>
            <label className="label">برچسب‌ها (با کاما جدا کنید)</label>
            <input className="input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="مشتری وفادار, VIP" />
          </div>
          <div><label className="label">یادداشت داخلی</label><textarea className="input min-h-20" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          {error && <Alert>{error}</Alert>}
        </div>
      </Modal>
    </div>
  );
}
