import { useEffect, useState } from 'react';
import { api, type ApiKey, type QuickReply } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, CopyField, EmptyState, Modal, PageHeader, SectionHeader, Spinner } from '../components/ui';
import { Icon } from '../components/icons';
import { formatDate } from '../lib/utils';

type Tab = 'general' | 'quick' | 'api' | 'widget' | 'profile';

const TABS: { id: Tab; label: string; icon: keyof typeof Icon }[] = [
  { id: 'general', label: 'عمومی', icon: 'settings' },
  { id: 'quick', label: 'پاسخ‌های سریع', icon: 'bolt' },
  { id: 'widget', label: 'ویجت سایت', icon: 'channels' },
  { id: 'api', label: 'API', icon: 'external' },
  { id: 'profile', label: 'حساب من', icon: 'user' },
];

export default function Settings() {
  const { org, user, refresh } = useSession();
  const orgId = org!.org_id;
  const [tab, setTab] = useState<Tab>('general');
  const canManage = ['owner', 'admin'].includes(org?.role || '');
  const [settings, setSettings] = useState<any>(null);
  const [orgName, setOrgName] = useState(org?.org_name || '');
  const [saved, setSaved] = useState('');
  const [quickReplies, setQuickReplies] = useState<QuickReply[]>([]);
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [newKey, setNewKey] = useState('');
  const [qrOpen, setQrOpen] = useState(false);
  const [qrForm, setQrForm] = useState({ title: '', body: '' });
  const [profile, setProfile] = useState({ name: '', currentPassword: '', password: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api.settings(orgId).then((r) => setSettings(r.settings)).catch(() => setSettings({}));
    api.quickReplies(orgId).then((r) => setQuickReplies(r.items)).catch(() => {});
    api.apiKeys(orgId).then((r) => setKeys(r.keys)).catch(() => {});
    setProfile((p) => ({ ...p, name: user?.name || '' }));
  }, [orgId, user?.name]);

  async function saveGeneral() {
    setSaved('');
    setError('');
    try {
      const { settings: next } = await api.saveSettings(orgId, { settings, name: orgName });
      setSettings(next);
      setSaved('تنظیمات با موفقیت ذخیره شد.');
      await refresh();
      setTimeout(() => setSaved(''), 2800);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createQuickReply() {
    try {
      const { item } = await api.createQuickReply(orgId, qrForm);
      setQuickReplies((q) => [item, ...q]);
      setQrOpen(false);
      setQrForm({ title: '', body: '' });
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function createKey() {
    try {
      const { key } = await api.createApiKey(orgId, `کلید ${new Date().toLocaleDateString('fa-IR')}`);
      setNewKey(key);
      const { keys: list } = await api.apiKeys(orgId);
      setKeys(list);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function saveProfile() {
    setSaved('');
    setError('');
    try {
      await api.updateProfile({ name: profile.name, ...(profile.password ? { password: profile.password, currentPassword: profile.currentPassword } : {}) });
      setSaved('پروفایل به‌روزرسانی شد.');
      setProfile((p) => ({ ...p, password: '', currentPassword: '' }));
      await refresh();
      setTimeout(() => setSaved(''), 2800);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 lg:p-6">
      <PageHeader title="تنظیمات" subtitle="پیکربندی سازمان، پاسخ‌های سریع، ویجت سایت و دسترسی‌های API" />

      {saved && <Alert tone="success" onClose={() => setSaved('')}>{saved}</Alert>}
      {error && <Alert onClose={() => setError('')}>{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[190px_1fr]">
        {/* side tabs */}
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {TABS.map((t) => {
            const IconCmp = Icon[t.icon];
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2.5 text-[11px] font-medium transition ${
                  tab === t.id
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/[.05]'
                }`}
              >
                <IconCmp className="h-4 w-4" />
                {t.label}
              </button>
            );
          })}
        </nav>

        <div className="min-w-0 space-y-3">
          {!settings && tab === 'general' ? (
            <Spinner />
          ) : null}

          {tab === 'general' && settings && (
            <div className="card p-4">
              <SectionHeader title="اطلاعات سازمان" subtitle="این اطلاعات در رابط کاربری و صفحه ورود نمایش داده می‌شود" />
              <div className="space-y-3">
                <div>
                  <label className="label">نام سازمان</label>
                  <input className="input" value={orgName} onChange={(e) => setOrgName(e.target.value)} disabled={!canManage} />
                </div>
                <div>
                  <label className="label">پیام خوش‌آمد ویجت سایت</label>
                  <input
                    className="input"
                    value={settings?.welcome || ''}
                    onChange={(e) => setSettings({ ...settings, welcome: e.target.value })}
                    placeholder="سلام! چطور می‌تونیم کمکتون کنیم؟"
                    disabled={!canManage}
                  />
                </div>

                <div className="rounded-xl border border-slate-200 p-3 dark:border-white/[.08]">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-400"
                      checked={!!settings?.autoReply?.enabled}
                      onChange={(e) => setSettings({ ...settings, autoReply: { ...(settings?.autoReply || {}), enabled: e.target.checked } })}
                      disabled={!canManage}
                    />
                    پاسخ خودکار به اولین پیام هر گفتگو
                  </label>
                  <textarea
                    className="input mt-2 min-h-16 text-xs"
                    placeholder="متن پاسخ خودکار..."
                    value={settings?.autoReply?.text || ''}
                    onChange={(e) => setSettings({ ...settings, autoReply: { ...(settings?.autoReply || {}), text: e.target.value } })}
                    disabled={!canManage || !settings?.autoReply?.enabled}
                  />
                  <p className="mt-1 text-[10px] text-slate-400">این پیام فقط یک‌بار و بلافاصله پس از اولین پیام هر مخاطب ارسال می‌شود.</p>
                </div>

                {canManage && (
                  <button className="btn-primary" onClick={saveGeneral}>
                    <Icon.check className="h-4 w-4" />
                    ذخیره تنظیمات
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'quick' && (
            <div className="card p-4">
              <SectionHeader
                title="پاسخ‌های سریع"
                subtitle="متن‌های آماده که در صندوق ورودی با یک کلیک قابل استفاده هستند"
                action={<button className="btn-primary btn-sm" onClick={() => setQrOpen(true)}><Icon.plus className="h-3.5 w-3.5" />جدید</button>}
              />
              {quickReplies.length === 0 ? (
                <EmptyState icon={<Icon.bolt className="h-6 w-6" />} title="هنوز پاسخ سریعی نساخته‌اید" description="متن‌های پرتکرار را اینجا ذخیره کنید تا پاسخ‌دهی سریع‌تر شود." compact />
              ) : (
                <ul className="divide-y divide-slate-50 dark:divide-white/[.04]">
                  {quickReplies.map((q) => (
                    <li key={q.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">{q.title}</div>
                        <div className="mt-0.5 line-clamp-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">{q.body}</div>
                      </div>
                      <button
                        className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                        onClick={async () => { await api.deleteQuickReply(orgId, q.id); setQuickReplies((list) => list.filter((x) => x.id !== q.id)); }}
                      >
                        <Icon.trash className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tab === 'widget' && (
            <div className="card p-4">
              <SectionHeader title="ویجت گفتگوی سایت" subtitle="یک دکمه گفتگو به سایت خود اضافه کنید" />
              <div className="space-y-3">
                <CopyField
                  label="کد اسکریپت (قبل از </body> قرار دهید)"
                  value={`<script src="${window.location.origin}/widget.js" data-channel="CHANNEL_ID" data-api="${window.location.origin}" data-color="#3563ff" data-title="پشتیبانی" defer></script>`}
                />
                <div className="rounded-xl bg-slate-50 p-3 text-[10px] leading-6 text-slate-500 dark:bg-white/[.03] dark:text-slate-400">
                  <div className="mb-1 font-semibold text-slate-600 dark:text-slate-300">مراحل نصب:</div>
                  <ol className="list-inside list-decimal space-y-0.5">
                    <li>در صفحه «کانال‌ها» یک کانال از نوع «ویجت سایت» بسازید.</li>
                    <li>شناسه آن کانال را جایگزین <code dir="ltr" className="rounded bg-white px-1 dark:bg-white/10">CHANNEL_ID</code> کنید.</li>
                    <li>کد را قبل از بسته شدن تگ body در سایت قرار دهید.</li>
                    <li>پیام‌های بازدیدکنندگان در صندوق ورودی همین سازمان ظاهر می‌شود.</li>
                  </ol>
                </div>
              </div>
            </div>
          )}

          {tab === 'api' && (
            <div className="space-y-3">
              <div className="card p-4">
                <SectionHeader
                  title="کلیدهای API"
                  subtitle="برای اتصال CRM، فروشگاه یا ربات‌های خارجی"
                  action={canManage && <button className="btn-primary btn-sm" onClick={createKey}><Icon.plus className="h-3.5 w-3.5" />کلید جدید</button>}
                />
                {newKey && (
                  <div className="mb-3">
                    <Alert tone="warning">کلید جدید ساخته شد — فقط همین یک‌بار نمایش داده می‌شود، آن را ذخیره کنید.</Alert>
                    <div className="mt-2"><CopyField value={newKey} /></div>
                  </div>
                )}
                {keys.length === 0 ? (
                  <EmptyState icon={<Icon.external className="h-6 w-6" />} title="کلیدی ساخته نشده" description="با ساخت کلید، می‌توانید از سیستم‌های دیگر به این سازمان متصل شوید." compact />
                ) : (
                  <ul className="divide-y divide-slate-50 dark:divide-white/[.04]">
                    {keys.map((k) => (
                      <li key={k.id} className="flex items-center justify-between gap-2 py-2.5">
                        <div>
                          <div className="text-xs font-medium text-slate-700 dark:text-slate-200">{k.name}</div>
                          <div className="font-mono text-[10px] text-slate-400" dir="ltr">{k.prefix}••••••••</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-slate-400">{formatDate(k.created_at)}</span>
                          <button
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
                            onClick={async () => { await api.deleteApiKey(orgId, k.id); setKeys((l) => l.filter((x) => x.id !== k.id)); }}
                          >
                            <Icon.trash className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="card p-4">
                <SectionHeader title="مستندات API" subtitle="نقاط پایانی عمومی با احراز هویت X-API-Key" />
                <div className="space-y-1.5">
                  {[
                    ['GET', '/api/v1/channels', 'لیست کانال‌ها'],
                    ['GET', '/api/v1/conversations', 'لیست گفتگوها'],
                    ['GET', '/api/v1/conversations/{id}/messages', 'پیام‌های یک گفتگو'],
                    ['POST', '/api/v1/conversations/{id}/messages', 'ارسال پیام'],
                  ].map(([method, path, desc]) => (
                    <div key={path} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 dark:bg-white/[.03]">
                      <Badge tone={method === 'GET' ? 'green' : 'brand'}>{method}</Badge>
                      <code className="font-mono text-[10px] text-slate-600 dark:text-slate-300" dir="ltr">{path}</code>
                      <span className="mr-auto text-[10px] text-slate-400">{desc}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[10px] text-slate-400">
                  احراز هویت: هدر <code dir="ltr" className="rounded bg-slate-100 px-1 dark:bg-white/10">X-API-Key: hp_...</code>
                </div>
              </div>
            </div>
          )}

          {tab === 'profile' && (
            <div className="card p-4">
              <SectionHeader title="حساب کاربری من" subtitle="اطلاعات شخصی و امنیت حساب" />
              <div className="space-y-3">
                <div><label className="label">نام</label><input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
                <div><label className="label">ایمیل</label><input className="input" dir="ltr" value={user?.email || ''} disabled /></div>
                <div className="rounded-xl border border-slate-200 p-3 dark:border-white/[.08]">
                  <div className="mb-2 text-xs font-semibold text-slate-700 dark:text-slate-200">تغییر رمز عبور</div>
                  <div className="space-y-2">
                    <input className="input" type="password" dir="ltr" placeholder="رمز فعلی" value={profile.currentPassword} onChange={(e) => setProfile({ ...profile, currentPassword: e.target.value })} />
                    <input className="input" type="password" dir="ltr" placeholder="رمز جدید (حداقل ۸ کاراکتر)" value={profile.password} onChange={(e) => setProfile({ ...profile, password: e.target.value })} />
                  </div>
                </div>
                <button className="btn-primary" onClick={saveProfile}>
                  <Icon.check className="h-4 w-4" />
                  ذخیره تغییرات
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        title="پاسخ سریع جدید"
        footer={
          <>
            <button className="btn-ghost btn-sm" onClick={() => setQrOpen(false)}>انصراف</button>
            <button className="btn-primary btn-sm" onClick={createQuickReply}>ساخت</button>
          </>
        }
      >
        <div className="space-y-3">
          <div><label className="label">عنوان</label><input className="input" value={qrForm.title} onChange={(e) => setQrForm({ ...qrForm, title: e.target.value })} placeholder="مثلاً اطلاعات ارسال" /></div>
          <div><label className="label">متن پاسخ</label><textarea className="input min-h-24" value={qrForm.body} onChange={(e) => setQrForm({ ...qrForm, body: e.target.value })} /></div>
        </div>
      </Modal>
    </div>
  );
}
