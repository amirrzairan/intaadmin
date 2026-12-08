import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { api } from '../lib/api';
import { Avatar } from './ui';
import { ROLE_LABEL } from '../lib/utils';

const NAV = [
  { to: '/', label: 'داشبورد', icon: '📊', end: true },
  { to: '/inbox', label: 'صندوق ورودی', icon: '💬' },
  { to: '/channels', label: 'کانال‌ها', icon: '🔌' },
  { to: '/contacts', label: 'مخاطبین', icon: '👥' },
  { to: '/team', label: 'کاربران و نقش‌ها', icon: '🛡️' },
  { to: '/settings', label: 'تنظیمات', icon: '⚙️' },
];

export default function AppLayout() {
  const { user, org, orgs, switchOrg, logout, setOrgs } = useSession();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newWorkspace, setNewWorkspace] = useState('');
  const [creating, setCreating] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  async function createWorkspace() {
    if (newWorkspace.trim().length < 2) return;
    setCreating(true);
    try {
      const { orgs: updated, org: created } = await api.createOrg(newWorkspace.trim());
      setOrgs(updated);
      switchOrg(created.id);
      setNewWorkspace('');
      navigate('/');
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex h-full min-h-screen bg-slate-50">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 w-64 shrink-0 border-l border-slate-200 bg-white transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center gap-2 px-5 py-4">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm">
              <span className="text-base">◉</span>
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold text-slate-900">همراه پیام</div>
              <div className="text-[10px] text-slate-400">مدیریت پیام‌رسان‌ها</div>
            </div>
          </div>

          {/* Workspace switcher */}
          <div className="px-3">
            <label className="mb-1 block text-[10px] font-medium text-slate-400">فضای کاری</label>
            <select
              className="input text-xs"
              value={org?.org_id ?? ''}
              onChange={(e) => switchOrg(Number(e.target.value))}
            >
              {orgs.map((o) => (
                <option key={o.org_id} value={o.org_id}>
                  {o.org_name} — {ROLE_LABEL[o.role] || o.role}
                </option>
              ))}
            </select>
          </div>

          <nav className="mt-4 flex-1 space-y-1 overflow-y-auto px-3 pb-3">
            {NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}
              >
                <span className="text-base">{item.icon}</span>
                {item.label}
              </NavLink>
            ))}
            {user?.isPlatformAdmin && (
              <NavLink to="/admin" className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''}`}>
                <span className="text-base">🧩</span>
                پنل مدیر پلتفرم
              </NavLink>
            )}

            <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-2.5">
              <div className="mb-1.5 text-[10px] font-medium text-slate-500">ساخت فضای کاری جدید</div>
              <input
                className="input mb-1.5 text-[11px]"
                placeholder="نام سازمان"
                value={newWorkspace}
                onChange={(e) => setNewWorkspace(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && createWorkspace()}
              />
              <button className="btn-ghost btn-sm w-full" onClick={createWorkspace} disabled={creating}>
                {creating ? '...' : '+ افزودن'}
              </button>
            </div>
          </nav>

          <div className="border-t border-slate-100 p-3">
            <div className="flex items-center gap-2.5">
              <Avatar name={user?.name} id={user?.id} />
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-xs font-semibold text-slate-800">{user?.name}</div>
                <div className="truncate text-[10px] text-slate-400">{org ? ROLE_LABEL[org.role] : ''}</div>
              </div>
              <button
                onClick={() => logout()}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                title="خروج"
              >
                ⎋
              </button>
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-2.5 lg:hidden">
          <button className="btn-ghost btn-sm" onClick={() => setMobileOpen(true)}>☰</button>
          <span className="text-sm font-semibold">همراه پیام</span>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
