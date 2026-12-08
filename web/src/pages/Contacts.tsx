import { useEffect, useState } from 'react';
import { api, type Contact } from '../lib/api';
import { useSession } from '../lib/session';
import { Avatar, Badge, EmptyState, Modal, Spinner } from '../components/ui';
import { channelMeta, formatDate, relativeTime } from '../lib/utils';

export default function Contacts() {
  const { org } = useSession();
  const orgId = org!.org_id;
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [form, setForm] = useState({ name: '', phone: '', email: '', notes: '', tags: '' });
  const [error, setError] = useState('');

  async function load(q = '') {
    const { contacts: list } = await api.contacts(orgId, q ? { search: q } : {});
    setContacts(list);
  }

  useEffect(() => {
    void load();
  }, [orgId]);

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

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">مخاطبین</h1>
          <p className="mt-0.5 text-xs text-slate-500">همه افرادی که از کانال‌های شما پیام داده‌اند، با برچسب و یادداشت.</p>
        </div>
        <input className="input max-w-xs text-xs" placeholder="جستجو نام، شماره، ایمیل..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {!contacts ? (
        <Spinner />
      ) : contacts.length === 0 ? (
        <div className="card"><EmptyState icon="👥" title="مخاطبی وجود ندارد" description="به‌محض دریافت اولین پیام از هر کاربر، مخاطب به‌طور خودکار ساخته می‌شود." /></div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="table-th">مخاطب</th>
                  <th className="table-th">کانال</th>
                  <th className="table-th">گفتگوها</th>
                  <th className="table-th">برچسب‌ها</th>
                  <th className="table-th">آخرین فعالیت</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {contacts.map((c) => {
                  const meta = channelMeta(c.channel_type);
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/60">
                      <td className="table-td">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={c.name} id={c.id} size="sm" />
                          <div>
                            <div className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                              {c.name || 'بدون نام'}
                              {c.is_blocked ? <Badge tone="rose">مسدود</Badge> : null}
                            </div>
                            <div className="text-[10px] text-slate-400" dir="ltr">{c.username ? `@${c.username}` : c.phone || '—'}</div>
                          </div>
                        </div>
                      </td>
                      <td className="table-td text-[11px]">{meta.icon} {c.channel_name}</td>
                      <td className="table-td text-xs num">{c.conversation_count}</td>
                      <td className="table-td">
                        <div className="flex flex-wrap gap-1">
                          {c.tags.length === 0 ? <span className="text-[10px] text-slate-300">—</span> : c.tags.map((t) => <Badge key={t} tone="brand">{t}</Badge>)}
                        </div>
                      </td>
                      <td className="table-td text-[10px] text-slate-500">{c.last_seen_at ? relativeTime(c.last_seen_at) : formatDate(c.created_at)}</td>
                      <td className="table-td">
                        <div className="flex gap-1">
                          <button className="btn-ghost btn-sm" onClick={() => openEdit(c)}>ویرایش</button>
                          <button className="btn-ghost btn-sm" onClick={() => toggleBlock(c)}>{c.is_blocked ? 'رفع مسدودی' : 'مسدود'}</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)} title="ویرایش مخاطب">
        <div className="space-y-3">
          <div><label className="label">نام</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">شماره تماس</label><input className="input" dir="ltr" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
            <div><label className="label">ایمیل</label><input className="input" dir="ltr" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          </div>
          <div><label className="label">برچسب‌ها (با کاما جدا کنید)</label><input className="input" value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="مشتری وفادار, VIP" /></div>
          <div><label className="label">یادداشت</label><textarea className="input min-h-20" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          {error && <div className="text-xs text-rose-600">{error}</div>}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" onClick={save}>ذخیره</button>
            <button className="btn-ghost" onClick={() => setEditing(null)}>انصراف</button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
