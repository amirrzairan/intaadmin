import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { Alert } from '../components/ui';

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useSession();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register({ email, name, password, orgName });
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'خطا در ورود');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-bl from-brand-700 via-brand-600 to-brand-800 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div>
          <div className="mb-8 flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-xl backdrop-blur">◉</div>
            <div>
              <div className="text-lg font-bold">همراه پیام</div>
              <div className="text-xs text-white/70">پلتفرم یکپارچه مدیریت پیام‌رسان‌ها</div>
            </div>
          </div>
          <h1 className="max-w-md text-3xl font-bold leading-relaxed">
            همه پیام‌های مشتریان شما، در یک صندوق ورودی
          </h1>
          <p className="mt-4 max-w-md text-sm leading-7 text-white/80">
            اینستاگرام، تلگرام، واتساپ، بله، سروش، ایتا، روبیکا و ویجت سایت — با تیم پشتیبانی، نقش‌های کاربری و
            داده‌های کاملاً تفکیک‌شده برای هر سازمان.
          </p>
        </div>

        <div className="grid grid-cols-4 gap-3">
          {[
            { icon: '✈️', label: 'تلگرام' },
            { icon: '🟢', label: 'بله' },
            { icon: '🟠', label: 'سروش' },
            { icon: '💬', label: 'واتساپ' },
            { icon: '📸', label: 'اینستاگرام' },
            { icon: '🟡', label: 'ایتا' },
            { icon: '🟣', label: 'روبیکا' },
            { icon: '🌐', label: 'ویجت سایت' },
          ].map((c) => (
            <div key={c.label} className="rounded-xl bg-white/10 px-2 py-3 text-center backdrop-blur">
              <div className="text-lg">{c.icon}</div>
              <div className="mt-1 text-[10px] text-white/80">{c.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Form */}
      <div className="flex items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">◉</div>
            <span className="font-bold text-slate-900">همراه پیام</span>
          </div>

          <h2 className="text-xl font-bold text-slate-900">
            {mode === 'login' ? 'ورود به حساب' : 'ساخت حساب جدید'}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {mode === 'login' ? 'برای مدیریت پیام‌ها وارد شوید.' : 'اولین کاربر پلتفرم، مدیر کل می‌شود.'}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="label">نام و نام خانوادگی</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً سارا احمدی" required />
                </div>
                <div>
                  <label className="label">نام سازمان / کسب‌وکار</label>
                  <input className="input" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="مثلاً فروشگاه نمونه" />
                </div>
              </>
            )}
            <div>
              <label className="label">ایمیل</label>
              <input className="input" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>
            <div>
              <label className="label">رمز عبور</label>
              <input
                className="input"
                type="password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="حداقل ۸ کاراکتر"
                minLength={8}
                required
              />
            </div>

            {error && <Alert>{error}</Alert>}

            <button type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? 'لطفاً صبر کنید...' : mode === 'login' ? 'ورود' : 'ساخت حساب و سازمان'}
            </button>
          </form>

          <div className="mt-5 text-center text-xs text-slate-500">
            {mode === 'login' ? (
              <>حساب ندارید؟ <Link to="/register" className="font-medium text-brand-600 hover:underline">ثبت‌نام کنید</Link></>
            ) : (
              <>قبلاً ثبت‌نام کرده‌اید؟ <Link to="/login" className="font-medium text-brand-600 hover:underline">وارد شوید</Link></>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
