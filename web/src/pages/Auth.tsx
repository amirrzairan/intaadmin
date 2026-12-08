import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { Alert } from '../components/ui';
import { Icon } from '../components/icons';
import { useTheme } from '../lib/theme';

const CHANNEL_TILES = [
  { icon: '✈️', label: 'تلگرام' },
  { icon: '🟢', label: 'بله' },
  { icon: '🟠', label: 'سروش' },
  { icon: '💬', label: 'واتساپ' },
  { icon: '📸', label: 'اینستاگرام' },
  { icon: '🟡', label: 'ایتا' },
  { icon: '🟣', label: 'روبیکا' },
  { icon: '🌐', label: 'ویجت سایت' },
];

export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const { login, register } = useSession();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="grid min-h-screen bg-slate-50 dark:bg-ink-900 lg:grid-cols-2">
      {/* ---------- brand panel ---------- */}
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-700 via-brand-600 to-brand-800" />
        <div className="mesh absolute inset-0 opacity-80" />
        <div className="grid-bg absolute inset-0 opacity-30" />

        <div className="relative z-10 flex flex-1 flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15 text-xl backdrop-blur">
              <span className="font-black">◉</span>
            </div>
            <div>
              <div className="text-lg font-bold">همراه پیام</div>
              <div className="text-xs text-white/70">پلتفرم یکپارچه مدیریت پیام‌رسان‌ها</div>
            </div>
          </div>

          <div>
            <h1 className="max-w-md text-[2rem] font-bold leading-[1.5]">
              همه پیام‌های مشتریان، در یک صندوق ورودی هوشمند
            </h1>
            <p className="mt-4 max-w-md text-sm leading-7 text-white/75">
              اینستاگرام، تلگرام، واتساپ، بله، سروش، ایتا و روبیکا را به تیم پشتیبانی‌تان وصل کنید؛
              با برچسب‌گذاری حرفه‌ای، گزارش‌های تحلیلی و دسترسی کاملاً تفکیک‌شده.
            </p>

            <div className="mt-6 flex flex-wrap gap-2 text-[11px]">
              {['صندوق ورودی مشترک', 'سیستم برچسب‌گذاری', 'گزارش تحلیلی', 'نقش‌های کاربری'].map((f) => (
                <span key={f} className="flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 backdrop-blur">
                  <Icon.check className="h-3 w-3" />
                  {f}
                </span>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {CHANNEL_TILES.map((c) => (
              <div key={c.label} className="rounded-xl bg-white/10 px-2 py-3 text-center backdrop-blur transition hover:bg-white/20">
                <div className="text-lg">{c.icon}</div>
                <div className="mt-1 text-[10px] text-white/80">{c.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ---------- form ---------- */}
      <div className="relative flex items-center justify-center p-6">
        <button
          onClick={toggle}
          className="absolute left-5 top-5 rounded-xl border border-slate-200 p-2 text-slate-400 transition hover:bg-slate-100 dark:border-white/10 dark:hover:bg-white/10"
          title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
        >
          {theme === 'dark' ? <Icon.sun className="h-4 w-4" /> : <Icon.moon className="h-4 w-4" />}
        </button>

        <div className="w-full max-w-sm">
          <div className="mb-7 flex items-center gap-2 lg:hidden">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white">
              <span className="font-black">◉</span>
            </div>
            <span className="font-bold text-slate-900 dark:text-white">همراه پیام</span>
          </div>

          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
            {mode === 'login' ? 'خوش آمدید 👋' : 'ساخت حساب جدید'}
          </h2>
          <p className="mt-1.5 text-xs leading-6 text-slate-500 dark:text-slate-400">
            {mode === 'login'
              ? 'برای ادامه، اطلاعات حساب خود را وارد کنید.'
              : 'سازمان خود را بسازید؛ اولین کاربر مدیر کل پلتفرم می‌شود.'}
          </p>

          <form onSubmit={submit} className="mt-6 space-y-3.5">
            {mode === 'register' && (
              <div className="grid gap-3">
                <div>
                  <label className="label">نام و نام خانوادگی</label>
                  <div className="relative">
                    <Icon.user className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
                    <input className="input pr-9" value={name} onChange={(e) => setName(e.target.value)} placeholder="مثلاً سارا احمدی" required />
                  </div>
                </div>
                <div>
                  <label className="label">نام سازمان / کسب‌وکار</label>
                  <div className="relative">
                    <Icon.building className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-300" />
                    <input className="input pr-9" value={orgName} onChange={(e) => setOrgName(e.target.value)} placeholder="مثلاً فروشگاه نمونه" />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="label">ایمیل</label>
              <input className="input" type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            </div>

            <div>
              <label className="label">رمز عبور</label>
              <div className="relative">
                <input
                  className="input pl-10"
                  type={showPassword ? 'text' : 'password'}
                  dir="ltr"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="حداقل ۸ کاراکتر"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"
                  tabIndex={-1}
                  aria-label="نمایش رمز"
                >
                  {showPassword ? <Icon.close className="h-3.5 w-3.5" /> : <Icon.eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {error && <Alert>{error}</Alert>}

            <button type="submit" className="btn-primary w-full py-2.5" disabled={busy}>
              {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" /> : null}
              {busy ? 'لطفاً صبر کنید...' : mode === 'login' ? 'ورود به حساب' : 'ساخت حساب و سازمان'}
            </button>
          </form>

          <div className="mt-5 rounded-xl bg-slate-100/70 p-2.5 text-center text-xs text-slate-500 dark:bg-white/[.04] dark:text-slate-400">
            {mode === 'login' ? (
              <>حساب ندارید؟ <Link to="/register" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">ثبت‌نام کنید</Link></>
            ) : (
              <>قبلاً ثبت‌نام کرده‌اید؟ <Link to="/login" className="font-semibold text-brand-600 hover:underline dark:text-brand-300">وارد شوید</Link></>
            )}
          </div>

          <p className="mt-5 text-center text-[10px] leading-5 text-slate-400">
            با ورود، <span className="underline decoration-dotted">شرایط استفاده</span> و
            <span className="underline decoration-dotted"> سیاست حفظ حریم خصوصی</span> را می‌پذیرید.
          </p>
        </div>
      </div>
    </div>
  );
}
