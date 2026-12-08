import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Avatar, Badge, Modal, Spinner } from '../components/ui';
import { ROLE_LABEL, formatDateTime, relativeTime } from '../lib/utils';

const ROLE_HINT: Record<string, string> = {
  owner: 'دسترسی کامل: تنظیمات، اعضا، کانال‌ها و حذف سازمان',
  admin: 'مدیریت کانال‌ها، اعضا و گزارش‌ها',
  agent: 'پاسخ به گفتگوها و مدیریت مخاطبین',
  viewer: 'فقط مشاهده گفتگوها (بدون ارسال پیام)',
};

export default function Team() {
  const { org, user } = useSession();
  const orgId = org!.org_id;
  const [members, setMembers] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'agent' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const canManage = ['owner', 'admin'].includes(org?.role || '');

  async function load() {
    const { members: list } = await api.members(orgId);
    setMembers(list);
  }

  useEffect(() => {
    void load();
  }, [orgId]);

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api.addMember(orgId, form);
      setOpen(false);
      setForm({ name: '', email: '', password: '', role: 'agent' });
      setNotice(result.created ? 'کاربر جدید ساخته و به سازمان اضافه شد.' : 'کاربر به سازمان اضافه شد.');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function changeRole(userId: number, role: string) {
    try {
      await api.setRole(orgId, userId, role);
      await load();
    } catch (err: any) {
      setNotice('');
      setError(err.message);
    }
  }

  async function remove(userId: number, name: string) {
    if (!window.confirm(`«${name}» از این سازمان حذف شود؟`)) return;
    try {
      await api.removeMember(orgId, userId);
      await load();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">کاربران و نقش‌ها</h1>
          <p className="mt-0.5 text-xs text-slate-500">هر کاربر فقط به داده‌های همین سازمان دسترسی دارد؛ فضاهای کاری دیگر برای او کاملاً جدا هستند.</p>
        </div>
        {canManage && <button className="btn-primary btn-sm" onClick={() => { setOpen(true); setError(''); }}>+ افزودن کاربر</button>}
      </div>

      {notice && <Alert tone="success">{notice}</Alert>}
      {error && !open && <Alert>{error}</Alert>}

      <div className="card overflow-hidden">
        {!members ? (
          <Spinner />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px]">
              <thead className="bg-slate-50">
                <tr>
                  <th className="table-th">کاربر</th>
                  <th className="table-th">نقش</th>
                  <th className="table-th">آخرین ورود</th>
                  <th className="table-th">عضویت از</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {members.map((m) => (
                  <tr key={m.membership_id} className="hover:bg-slate-50/60">
                    <td className="table-td">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={m.name} id={m.id} size="sm" />
                        <div>
                          <div className="text-xs font-semibold text-slate-800">
                            {m.name} {m.id === user?.id && <span className="text-[9px] text-brand-600">(شما)</span>}
                          </div>
                          <div className="text-[10px] text-slate-400" dir="ltr">{m.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="table-td">
                      {canManage && m.role !== 'owner' ? (
                        <select className="input w-auto py-1 text-[11px]" value={m.role} onChange={(e) => changeRole(m.id, e.target.value)}>
                          <option value="admin">مدیر</option>
                          <option value="agent">کارشناس</option>
                          <option value="viewer">مشاهده‌گر</option>
                        </select>
                      ) : (
                        <Badge tone={m.role === 'owner' ? 'violet' : m.role === 'admin' ? 'brand' : 'slate'}>{ROLE_LABEL[m.role]}</Badge>
                      )}
                    </td>
                    <td className="table-td text-[10px] text-slate-500">{m.last_login_at ? relativeTime(m.last_login_at) : 'هرگز'}</td>
                    <td className="table-td text-[10px] text-slate-500">{formatDateTime(m.joined_at)}</td>
                    <td className="table-td">
                      {canManage && m.role !== 'owner' && m.id !== user?.id && (
                        <button className="btn-ghost btn-sm text-rose-600" onClick={() => remove(m.id, m.name)}>حذف</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card p-4">
        <h2 className="mb-2 text-sm font-semibold text-slate-800">راهنمای نقش‌ها</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(ROLE_HINT).map(([role, hint]) => (
            <div key={role} className="rounded-lg bg-slate-50 p-2.5">
              <div className="text-[11px] font-semibold text-slate-700">{ROLE_LABEL[role]}</div>
              <div className="mt-0.5 text-[10px] leading-5 text-slate-500">{hint}</div>
            </div>
          ))}
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="افزودن کاربر به سازمان">
        <form onSubmit={addMember} className="space-y-3">
          <div><label className="label">نام</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="label">ایمیل</label><input className="input" dir="ltr" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div>
            <label className="label">رمز عبور موقت <span className="text-[10px] text-slate-400">(اگر کاربر جدید است الزامی)</span></label>
            <input className="input" dir="ltr" type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="حداقل ۸ کاراکتر" />
          </div>
          <div>
            <label className="label">نقش</label>
            <select className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value="admin">مدیر</option>
              <option value="agent">کارشناس</option>
              <option value="viewer">مشاهده‌گر</option>
            </select>
          </div>
          {error && <Alert>{error}</Alert>}
          <div className="flex gap-2">
            <button className="btn-primary flex-1" type="submit" disabled={busy}>{busy ? '...' : 'افزودن'}</button>
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>انصراف</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
