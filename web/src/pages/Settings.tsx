import { useEffect, useState } from 'react';
import { api, type ApiKey, type QuickReply } from '../lib/api';
import { useSession } from '../lib/session';
import { Alert, Badge, CopyField, Modal, Spinner } from '../components/ui';
import { formatDate } from '../lib/utils';

type Tab = 'general' | 'quick' | 'api' | 'profile';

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
      setSaved('تنظیمات ذخیره شد.');
      await refresh();
      setTimeout(() => setSaved(''), 2500);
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
    } catch (err: any) {
      setError(err.message);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'general', label: 'عمومی' },
    { id: 'quick', label: 'پاسخ‌های سریع' },
    { id: 'api', label: 'API و وبهوک' },
    { id: 'profile', label: 'حساب من' },
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 lg:p-6">
      <h1 className="text-lg font-bold text-slate-900">تنظیمات</h1>

      <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {saved && <Alert tone="success">{saved}</Alert>}
      {error && <Alert>{error}</Alert>}

      {tab === 'general' && (
        <div className="card space-y-4 p-4">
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
          <div className="rounded-lg border border-slate-200 p-3">
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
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
          </div>
          {canManage && <button className="btn-primary" onClick={saveGeneral}>ذخیره تنظیمات</button>}

          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 text-xs font-semibold text-slate-700">نصب ویجت در سایت</div>
            <CopyField
              value={`<script src="${window.location.origin}/widget.js" data-channel="CHANNEL_ID" data-api="${window.location.origin}" data-color="#4f46e5" defer></script>`}
            />
            <div className="mt-1 text-[10px] text-slate-400">CHANNEL_ID را با شناسه کانال «ویجت سایت» از صفحه کانال‌ها جایگزین کنید.</div>
          </div>
        </div>
      )}

      {tab === 'quick' && (
        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">پاسخ‌های سریع</h2>
            <button className="btn-primary btn-sm" onClick={() => setQrOpen(true)}>+ جدید</button>
          </div>
          {quickReplies.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">هنوز پاسخ سریعی نساخته‌اید.</div>
          ) : (
            <ul className="divide-y divide-slate-50">
              {quickReplies.map((q) => (
                <li key={q.id} className="flex items-start justify-between gap-2 py-2.5">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800">{q.title}</div>
                    <div className="truncate text-[11px] text-slate-500">{q.body}</div>
                  </div>
                  <button className="btn-ghost btn-sm shrink-0 text-rose-600" onClick={async () => { await api.deleteQuickReply(orgId, q.id); setQuickReplies((list) => list.filter((x) => x.id !== q.id)); }}>حذف</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'api' && (
        <div className="space-y-3">
          <div className="card p-4">
            <h2 className="text-sm font-semibold text-slate-800">کلیدهای API</h2>
            <p className="mt-1 text-[11px] leading-5 text-slate-500">
              با این کلیدها می‌توانید از سیستم‌های دیگر (CRM، فروشگاه، ربات‌ها) به API این سازمان متصل شوید.
            </p>
            {newKey && <div className="mt-3"><CopyField label="کلید جدید (فقط یک‌بار نمایش داده می‌شود)" value={newKey} /></div>}
            <div className="mt-3">
              {keys.length === 0 ? (
                <div className="text-[11px] text-slate-400">کلیدی ساخته نشده است.</div>
              ) : (
                <ul className="divide-y divide-slate-50">
                  {keys.map((k) => (
                    <li key={k.id} className="flex items-center justify-between py-2">
                      <div>
                        <div className="text-xs font-medium text-slate-700">{k.name}</div>
                        <div className="font-mono text-[10px] text-slate-400" dir="ltr">{k.prefix}••••</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400">{formatDate(k.created_at)}</span>
                        <button className="btn-ghost btn-sm text-rose-600" onClick={async () => { await api.deleteApiKey(orgId, k.id); setKeys((l) => l.filter((x) => x.id !== k.id)); }}>حذف</button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {canManage && <button className="btn-primary mt-3" onClick={createKey}>ساخت کلید API</button>}
          </div>

          <div className="card p-4">
            <h2 className="text-sm font-semibold text-slate-800">مستندات کوتاه API</h2>
            <div className="mt-2 space-y-2 text-[11px] leading-6 text-slate-600">
              {[
                ['GET', '/api/v1/channels', 'لیست کانال‌ها'],
                ['GET', '/api/v1/conversations', 'لیست گفتگوها'],
                ['GET', '/api/v1/conversations/{id}/messages', 'پیام‌های یک گفتگو'],
                ['POST', '/api/v1/conversations/{id}/messages', 'ارسال پیام ({"text":"..."})'],
              ].map(([method, path, desc]) => (
                <div key={path} className="flex items-center gap-2 rounded bg-slate-50 px-2 py-1.5">
                  <Badge tone={method === 'GET' ? 'green' : 'brand'}>{method}</Badge>
                  <code className="font-mono text-[10px] text-slate-700" dir="ltr">{path}</code>
                  <span className="mr-auto text-[10px] text-slate-500">{desc}</span>
                </div>
              ))}
              <div className="text-[10px] text-slate-400">احراز هویت: هدر <code dir="ltr">X-API-Key: hp_...</code></div>
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="card space-y-3 p-4">
          <div><label className="label">نام</label><input className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} /></div>
          <div><label className="label">ایمیل</label><input className="input" dir="ltr" value={user?.email || ''} disabled /></div>
          <div className="border-t border-slate-100 pt-3">
            <div className="mb-2 text-xs font-semibold text-slate-700">تغییر رمز عبور</div>
            <div className="space-y-2">
              <input className="input" type="password" dir="ltr" placeholder="رمز فعلی" value={profile.currentPassword} onChange={(e) => setProfile({ ...profile, currentPassword: e.target.value })} />
              <input className="input" type="password" dir="ltr" placeholder="رمز جدید (حداقل ۸ کاراکتر)" value={profile.password} onChange={(e) => setProfile({ ...profile, password: e.target.value })} />
            </div>
          </div>
          <button className="btn-primary" onClick={saveProfile}>ذخیره</button>
        </div>
      )}

      <Modal open={qrOpen} onClose={() => setQrOpen(false)} title="پاسخ سریع جدید">
        <div className="space-y-3">
          <div><label className="label">عنوان</label><input className="input" value={qrForm.title} onChange={(e) => setQrForm({ ...qrForm, title: e.target.value })} placeholder="مثلاً اطلاعات ارسال" /></div>
          <div><label className="label">متن</label><textarea className="input min-h-24" value={qrForm.body} onChange={(e) => setQrForm({ ...qrForm, body: e.target.value })} /></div>
          <button className="btn-primary w-full" onClick={createQuickReply}>ساخت</button>
        </div>
      </Modal>
    </div>
  );
}
