import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, Modal, PageHeader, SectionHeader, Spinner, StatCard } from '../components/ui';
import { Icon } from '../components/icons';
import { faNum, formatDateTime, relativeTime } from '../lib/utils';

export default function PlatformAdmin() {
  const { user, refresh } = useSession();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [resetUser, setResetUser] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');
  const [deleteUser, setDeleteUser] = useState<any>(null);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busyDelete, setBusyDelete] = useState(false);

  async function load() {
    try {
      setData(await api.adminOverview());
    } catch (err: any) {
      setError(err.message);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  if (!user?.isPlatformAdmin) {
    return <div className="p-6"><Alert>این صفحه فقط برای مدیر پلتفرم است.</Alert></div>;
  }
  if (error) return <div className="p-6"><Alert>{error}</Alert></div>;
  if (!data) return <Spinner />;

  const kpis = [
    { label: 'کاربران', value: data.users, icon: <Icon.user className="h-4 w-4" />, tone: 'brand' as const },
    { label: 'سازمان‌ها', value: data.orgs, icon: <Icon.building className="h-4 w-4" />, tone: 'violet' as const },
    { label: 'کانال‌ها', value: data.channels, icon: <Icon.channels className="h-4 w-4" />, tone: 'sky' as const },
    { label: 'مخاطبین', value: data.contacts, icon: <Icon.contacts className="h-4 w-4" />, tone: 'green' as const },
    { label: 'پیام ۲۴ ساعت', value: data.messages24h, icon: <Icon.chat className="h-4 w-4" />, tone: 'amber' as const },
  ];

  async function toggleUser(id: number, isActive: boolean) {
    await api.adminUpdateUser(id, { isActive });
    await load();
  }

  async function performDeleteUser() {
    if (!deleteUser) return;
    setBusyDelete(true);
    try {
      await api.adminDeleteUser(deleteUser.id);
      setDeleteUser(null);
      setDeleteConfirm('');
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyDelete(false);
    }
  }

  async function resetPassword() {
    if (!resetUser || newPassword.length < 8) return;
    await api.adminUpdateUser(resetUser.id, { resetPassword: newPassword });
    setResetUser(null);
    setNewPassword('');
    await load();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 lg:p-6">
      <PageHeader
        title="پنل مدیر پلتفرم"
        subtitle="نمای کل سیستم: همه سازمان‌ها، کاربران، کانال‌ها و ترافیک پیام"
        actions={
          <div className="flex gap-1.5">
            <button className="btn-ghost btn-sm" onClick={() => { void load(); void refresh(); }}>
              <Icon.bolt className="h-3.5 w-3.5" />
              به‌روزرسانی
            </button>
            <Link to="/admin/danger" className="btn-ghost btn-sm text-rose-600 dark:text-rose-400">
              <Icon.trash className="h-3.5 w-3.5" />
              پاکسازی کامل
            </Link>
          </div>
        }
      />

      <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-5">
        {kpis.map((k) => (
          <StatCard key={k.label} label={k.label} value={faNum(k.value)} icon={k.icon} tone={k.tone} />
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3 dark:border-white/[.06]"><SectionHeader title="سازمان‌ها" subtitle="همه فضاهای کاری ساخته‌شده" /></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="bg-slate-50/80 dark:bg-white/[.03]">
              <tr>
                <th className="table-th">سازمان</th>
                <th className="table-th">اعضا</th>
                <th className="table-th">کانال‌ها</th>
                <th className="table-th">مخاطبین</th>
                <th className="table-th">تاریخ ساخت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-white/[.04]">
              {data.orgList.map((o: any) => (
                <tr key={o.id} className="table-row">
                  <td className="table-td">
                    <div className="text-xs font-semibold text-slate-800">{o.name}</div>
                    <div className="text-[10px] text-slate-400" dir="ltr">/{o.slug}</div>
                  </td>
                  <td className="table-td num text-xs">{faNum(o.members)}</td>
                  <td className="table-td num text-xs">{faNum(o.channels)}</td>
                  <td className="table-td num text-xs">{faNum(o.contacts)}</td>
                  <td className="table-td text-[10px] text-slate-500">{formatDateTime(o.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3 dark:border-white/[.06]"><SectionHeader title="کاربران پلتفرم" subtitle="مدیریت دسترسی و بازنشانی رمز" /></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="bg-slate-50/80 dark:bg-white/[.03]">
              <tr>
                <th className="table-th">کاربر</th>
                <th className="table-th">وضعیت</th>
                <th className="table-th">عضویت‌ها</th>
                <th className="table-th">آخرین ورود</th>
                <th className="table-th"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-white/[.04]">
              {data.userList.map((u: any) => (
                <tr key={u.id} className="table-row">
                  <td className="table-td">
                    <div className="text-xs font-semibold text-slate-800">
                      {u.name}
                      {u.is_platform_admin ? <Badge tone="violet">مدیر پلتفرم</Badge> : null}
                    </div>
                    <div className="text-[10px] text-slate-400" dir="ltr">{u.email}</div>
                  </td>
                  <td className="table-td">
                    <Badge tone={u.is_active ? 'green' : 'rose'}>{u.is_active ? 'فعال' : 'غیرفعال'}</Badge>
                  </td>
                  <td className="table-td num text-xs">{faNum(u.memberships)}</td>
                  <td className="table-td text-[10px] text-slate-500">{u.last_login_at ? relativeTime(u.last_login_at) : 'هرگز'}</td>
                  <td className="table-td">
                    <div className="flex gap-1">
                      <button className="btn-ghost btn-sm" onClick={() => setResetUser(u)}>تغییر رمز</button>
                      {u.id !== user.id && (
                        <>
                          <button className="btn-ghost btn-sm" onClick={() => toggleUser(u.id, !u.is_active)}>
                            {u.is_active ? 'غیرفعال' : 'فعال'}
                          </button>
                          <button
                            className="btn-ghost btn-sm text-rose-600 dark:text-rose-400"
                            onClick={() => { setDeleteUser(u); setDeleteConfirm(''); }}
                          >
                            حذف
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={!!deleteUser}
        onClose={() => setDeleteUser(null)}
        title="حذف قطعی کاربر"
        description={deleteUser?.email}
        size="sm"
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setDeleteUser(null)}>انصراف</button>
            <button
              className="btn-danger btn-sm"
              onClick={performDeleteUser}
              disabled={busyDelete || deleteConfirm !== 'DELETE'}
            >
              {busyDelete ? 'در حال حذف...' : 'حذف قطعی'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert>
            حساب <strong>{deleteUser?.name}</strong> برای همیشه حذف می‌شود.
            اگر تنها مالک سازمانی باشد، آن سازمان هم با تمام داده‌هایش حذف می‌گردد.
          </Alert>
          <div>
            <label className="label">برای تأیید <code dir="ltr" className="rounded bg-slate-100 px-1 dark:bg-white/10">DELETE</code> را بنویسید</label>
            <input className="input" dir="ltr" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} placeholder="DELETE" />
          </div>
        </div>
      </Modal>

      <Modal open={!!resetUser} onClose={() => setResetUser(null)} title={`تغییر رمز ${resetUser?.name || ''}`}>
        <div className="space-y-3">
          <input className="input" dir="ltr" placeholder="رمز جدید (حداقل ۸ کاراکتر)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
          <button className="btn-primary w-full" onClick={resetPassword} disabled={newPassword.length < 8}>ذخیره رمز جدید</button>
        </div>
      </Modal>
    </div>
  );
}
