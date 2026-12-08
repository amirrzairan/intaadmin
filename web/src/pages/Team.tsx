import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Avatar, Badge, EmptyState, Modal, PageHeader, SectionHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { ROLE_LABEL, formatDateTime, relativeTime } from '../lib/utils';

const ROLE_META: Record<string, { hint: string; tone: 'violet' | 'brand' | 'sky' | 'slate'; icon: keyof typeof Icon }> = {
  owner: { hint: 'دسترسی کامل به تنظیمات، اعضا، کانال‌ها و حذف سازمان', tone: 'violet', icon: 'shield' },
  admin: { hint: 'مدیریت کانال‌ها، اعضا، برچسب‌ها و گزارش‌ها', tone: 'brand', icon: 'settings' },
  agent: { hint: 'پاسخ به گفتگوها، برچسب‌گذاری و مدیریت مخاطبین', tone: 'sky', icon: 'chat' },
  viewer: { hint: 'فقط مشاهده گفتگوها بدون امکان ارسال پیام', tone: 'slate', icon: 'user' },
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

  useEffect(() => { void load(); }, [orgId]);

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
      setTimeout(() => setNotice(''), 3000);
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

  const counts = (members || []).reduce((acc: Record<string, number>, m) => {
    acc[m.role] = (acc[m.role] || 0) + 1;
    return acc;
  }, {});

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="کاربران و نقش‌ها"
        subtitle="هر کاربر فقط به داده‌های همین سازمان دسترسی دارد؛ فضای کاری سازمان‌های دیگر برای او کاملاً جدا و غیرقابل دسترس است."
        actions={canManage && (
          <button className="btn-primary btn-sm" onClick={() => { setOpen(true); setError(''); }}>
            <Icon.plus className="h-4 w-4" />
            افزودن کاربر
          </button>
        )}
      />

      {notice && <Alert tone="success" onClose={() => setNotice('')}>{notice}</Alert>}
      {error && !open && <Alert onClose={() => setError('')}>{error}</Alert>}

      {/* role summary */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {Object.entries(ROLE_META).map(([role, meta]) => {
          const IconCmp = Icon[meta.icon];
          return (
            <div key={role} className="card p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <IconCmp className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">{ROLE_LABEL[role]}</span>
                </div>
                <span className="text-lg font-bold text-slate-800 num dark:text-white">{counts[role] || 0}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="card overflow-hidden">
        {!members ? (
          <Spinner />
        ) : members.length === 0 ? (
          <EmptyState title="عضوی وجود ندارد" compact />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px]">
              <thead className="bg-slate-50/80 dark:bg-white/[.03]">
                <tr>
                  <th className="table-th">کاربر</th>
                  <th className="table-th">نقش</th>
                  <th className="table-th">وضعیت</th>
                  <th className="table-th">آخرین ورود</th>
                  <th className="table-th">عضویت از</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-white/[.04]">
                {members.map((m) => {
                  const meta = ROLE_META[m.role] || ROLE_META.agent;
                  return (
                    <tr key={m.membership_id} className="table-row">
                      <td className="table-td">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={m.name} id={m.id} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                              {m.name}
                              {m.id === user?.id && <span className="rounded bg-brand-50 px-1 text-[9px] text-brand-600 dark:bg-brand-500/15 dark:text-brand-300">شما</span>}
                            </div>
                            <div className="truncate text-[10px] text-slate-400" dir="ltr">{m.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="table-td">
                        {canManage && m.role !== 'owner' ? (
                          <select
                            className="input w-auto py-1 text-[11px]"
                            value={m.role}
                            onChange={(e) => changeRole(m.id, e.target.value)}
                          >
                            <option value="admin">مدیر</option>
                            <option value="agent">کارشناس</option>
                            <option value="viewer">مشاهده‌گر</option>
                          </select>
                        ) : (
                          <Badge tone={meta.tone}>{ROLE_LABEL[m.role]}</Badge>
                        )}
                      </td>
                      <td className="table-td">
                        <Badge tone={m.is_active ? 'green' : 'rose'} dot>{m.is_active ? 'فعال' : 'غیرفعال'}</Badge>
                      </td>
                      <td className="table-td text-[10px] text-slate-500">{m.last_login_at ? relativeTime(m.last_login_at) : 'هرگز'}</td>
                      <td className="table-td text-[10px] text-slate-500">{formatDateTime(m.joined_at)}</td>
                      <td className="table-td">
                        {canManage && m.role !== 'owner' && m.id !== user?.id && (
                          <button
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                            onClick={() => remove(m.id, m.name)}
                            title="حذف از سازمان"
                          >
                            <Icon.trash className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="card p-4">
        <SectionHeader title="راهنمای نقش‌ها" subtitle="سطح دسترسی هر نقش در این سازمان" />
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(ROLE_META).map(([role, meta]) => {
            const IconCmp = Icon[meta.icon];
            return (
              <div key={role} className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 dark:bg-white/[.03]">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white text-slate-500 shadow-sm dark:bg-white/10 dark:text-slate-300">
                  <IconCmp className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">{ROLE_LABEL[role]}</div>
                  <div className="mt-0.5 text-[10px] leading-5 text-slate-500 dark:text-slate-400">{meta.hint}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="افزودن کاربر به سازمان"
        description="اگر کاربر قبلاً ثبت‌نام کرده باشد، فقط به سازمان اضافه می‌شود"
        footer={
          <>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setOpen(false)}>انصراف</button>
            <button type="submit" form="member-form" className="btn-primary btn-sm" disabled={busy}>{busy ? '...' : 'افزودن'}</button>
          </>
        }
      >
        <form id="member-form" onSubmit={addMember} className="space-y-3">
          <div><label className="label">نام</label><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div><label className="label">ایمیل</label><input className="input" dir="ltr" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
          <div>
            <label className="label">رمز عبور موقت <span className="text-[10px] text-slate-400">(برای کاربر جدید الزامی)</span></label>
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
        </form>
      </Modal>
    </div>
  );
}
