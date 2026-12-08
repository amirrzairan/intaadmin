import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, DangerZone, Modal, PageHeader, SectionHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { faNum, formatDateTime } from '../lib/utils';

const TABLE_LABELS: Record<string, string> = {
  users: 'کاربران',
  orgs: 'سازمان‌ها',
  memberships: 'عضویت‌ها',
  invites: 'دعوت‌نامه‌ها',
  channels: 'کانال‌ها',
  contacts: 'مخاطبین',
  conversations: 'گفتگوها',
  messages: 'پیام‌ها',
  quick_replies: 'پاسخ‌های سریع',
  api_keys: 'کلیدهای API',
  labels: 'برچسب‌ها',
  conversation_labels: 'برچسب‌های گفتگو',
  activity_log: 'لاگ فعالیت',
};

export default function DangerZonePage() {
  const { user } = useSession();
  const [preview, setPreview] = useState<{ counts: Record<string, number>; phrase: string } | null>(null);
  const [backups, setBackups] = useState<{ name: string; sizeMb: string; createdAt: string }[]>([]);
  const [backupDir, setBackupDir] = useState('');
  const [open, setOpen] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [password, setPassword] = useState('');
  const [skipBackup, setSkipBackup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [restorePassword, setRestorePassword] = useState('');
  const [notice, setNotice] = useState('');

  async function load() {
    const [p, b] = await Promise.all([api.wipePreview(), api.backups()]);
    setPreview(p);
    setBackups(b.backups);
    setBackupDir(b.directory);
  }

  useEffect(() => { void load(); }, []);

  async function doBackup() {
    setBusy(true);
    setError('');
    try {
      const res = await api.createBackup();
      setNotice(`بکاپ ساخته شد: ${res.backup.name} (${res.backup.sizeMb} مگابایت)`);
      await load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function doWipe() {
    setBusy(true);
    setError('');
    try {
      await api.wipe({ confirm: phrase, password, skipBackup });
      // all data removed -> hard reload so the app returns to login
      window.location.href = '/login';
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  async function doRestore() {
    if (!restoreTarget) return;
    setBusy(true);
    setError('');
    try {
      await api.restoreBackup(restoreTarget, restorePassword);
      window.location.href = '/login';
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  }

  if (!user?.isPlatformAdmin) {
    return <div className="p-6"><Alert>این صفحه فقط برای مدیر پلتفرم است.</Alert></div>;
  }

  if (!preview) return <Spinner />;

  const totals = Object.entries(preview.counts).filter(([, v]) => v > 0);

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 lg:p-6">
      <PageHeader
        title="پاکسازی کامل و بکاپ"
        subtitle="همه داده‌های این نصب را یک‌جا حذف کنید یا از بکاپ بازیابی کنید. این بخش فقط برای مدیر پلتفرم است."
        actions={
          <button className="btn-ghost btn-sm" onClick={doBackup} disabled={busy}>
            <Icon.download className="h-3.5 w-3.5" />
            {busy ? '...' : 'بکاپ فوری'}
          </button>
        }
      />

      {notice && <Alert tone="success" onClose={() => setNotice('')}>{notice}</Alert>}
      {error && <Alert onClose={() => setError('')}>{error}</Alert>}

      {/* What will be deleted */}
      <div className="card p-4">
        <SectionHeader
          title="داده‌های فعلی"
          subtitle="اگر پاکسازی را اجرا کنید، این موارد حذف می‌شوند"
        />
        {totals.length === 0 ? (
          <div className="py-6 text-center text-[11px] text-slate-400">دیتابیس خالی است — چیزی برای حذف وجود ندارد.</div>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {totals.map(([table, count]) => (
              <div key={table} className="rounded-xl border border-slate-200 p-2.5 dark:border-white/[.08]">
                <div className="text-[10px] text-slate-400">{TABLE_LABELS[table] || table}</div>
                <div className="mt-0.5 text-lg font-bold text-slate-800 num dark:text-white">{faNum(count)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Wipe */}
      <DangerZone
        title="پاکسازی کامل همه داده‌ها"
        description="همه کاربران، سازمان‌ها، کانال‌ها، گفتگوها، پیام‌ها، برچسب‌ها و تنظیمات برای همیشه حذف می‌شود. برنامه به حالت اولیه برمی‌گردد و باید حساب جدید بسازید."
      >
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="rose" dot>بدون امکان بازگشت</Badge>
            <Badge tone="amber" dot>بکاپ خودکار قبل از حذف</Badge>
            <Badge tone="slate">نیاز به رمز عبور</Badge>
          </div>
          <button
            className="btn-danger"
            onClick={() => { setOpen(true); setPhrase(''); setPassword(''); setSkipBackup(false); setError(''); }}
            disabled={totals.length === 0}
          >
            <Icon.trash className="h-4 w-4" />
            پاکسازی کامل
          </button>
        </div>
      </DangerZone>

      {/* Backups */}
      <div className="card p-4">
        <SectionHeader
          title="بکاپ‌های موجود"
          subtitle={backupDir ? `مسیر: ${backupDir}` : undefined}
          action={
            <button className="btn-ghost btn-sm" onClick={doBackup} disabled={busy}>
              <Icon.plus className="h-3.5 w-3.5" />
              بکاپ جدید
            </button>
          }
        />
        {backups.length === 0 ? (
          <div className="py-6 text-center text-[11px] text-slate-400">هنوز بکاپی ساخته نشده است.</div>
        ) : (
          <ul className="divide-y divide-slate-50 dark:divide-white/[.04]">
            {backups.map((b) => (
              <li key={b.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="truncate font-mono text-[11px] text-slate-700 dark:text-slate-200" dir="ltr">{b.name}</div>
                  <div className="text-[9px] text-slate-400">
                    {formatDateTime(b.createdAt)} · {b.sizeMb} مگابایت
                  </div>
                </div>
                <button
                  className="btn-ghost btn-sm shrink-0"
                  onClick={() => { setRestoreTarget(b.name); setRestorePassword(''); setError(''); }}
                >
                  بازیابی
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 rounded-xl bg-slate-50 p-2.5 text-[10px] leading-6 text-slate-500 dark:bg-white/[.03] dark:text-slate-400">
          بکاپ‌ها در پوشه <code dir="ltr" className="rounded bg-white px-1 dark:bg-white/10">data/backups</code> ذخیره می‌شوند.
          برای بکاپ خودکار روزانه از <code dir="ltr" className="rounded bg-white px-1 dark:bg-white/10">scripts/backup.sh</code> با cron استفاده کنید.
        </div>
      </div>

      {/* Wipe confirm */}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="تأیید پاکسازی کامل"
        description="این عملیات تمام داده‌های نصب را حذف می‌کند"
        size="sm"
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setOpen(false)}>انصراف</button>
            <button
              className="btn-danger btn-sm"
              onClick={doWipe}
              disabled={busy || phrase.trim() !== preview.phrase || password.length === 0}
            >
              {busy ? 'در حال پاکسازی...' : 'پاک کردن همه چیز'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert>
            با این کار <strong>{faNum(preview.counts.users || 0)} کاربر</strong>،{' '}
            <strong>{faNum(preview.counts.orgs || 0)} سازمان</strong>،{' '}
            <strong>{faNum(preview.counts.conversations || 0)} گفتگو</strong> و{' '}
            <strong>{faNum(preview.counts.messages || 0)} پیام</strong> برای همیشه حذف می‌شوند.
          </Alert>

          <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-slate-200 p-2.5 dark:border-white/[.08]">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-rose-600 focus:ring-rose-400"
              checked={skipBackup}
              onChange={(e) => setSkipBackup(e.target.checked)}
            />
            <span className="text-[11px] leading-5 text-slate-600 dark:text-slate-300">
              بکاپ خودکار نگیر
              <span className="block text-[10px] text-rose-600 dark:text-rose-400">توصیه نمی‌شود — بدون بکاپ امکان بازگردانی وجود ندارد.</span>
            </span>
          </label>

          <div>
            <label className="label">رمز عبور فعلی</label>
            <input
              className="input"
              type="password"
              dir="ltr"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="برای تأیید هویت"
            />
          </div>

          <div>
            <label className="label">
              برای تأیید، عبارت <code className="rounded bg-slate-100 px-1 dark:bg-white/10">{preview.phrase}</code> را بنویسید
            </label>
            <input
              className="input"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder={preview.phrase}
            />
          </div>
        </div>
      </Modal>

      {/* Restore confirm */}
      <Modal
        open={!!restoreTarget}
        onClose={() => setRestoreTarget(null)}
        title="بازیابی از بکاپ"
        description={restoreTarget || undefined}
        size="sm"
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setRestoreTarget(null)}>انصراف</button>
            <button className="btn-primary btn-sm" onClick={doRestore} disabled={busy || restorePassword.length === 0}>
              {busy ? 'در حال بازیابی...' : 'بازیابی'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Alert tone="warning">
            داده‌های فعلی با محتوای این بکاپ جایگزین می‌شوند. پس از بازیابی باید دوباره وارد شوید.
          </Alert>
          <div>
            <label className="label">رمز عبور فعلی</label>
            <input
              className="input"
              type="password"
              dir="ltr"
              value={restorePassword}
              onChange={(e) => setRestorePassword(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
