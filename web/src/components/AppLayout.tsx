import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '../lib/session';
import { api } from '../lib/api';
import { useTheme } from '../lib/theme';
import { Avatar, Badge } from './ui';
import { Icon } from './icons';
import { ROLE_LABEL, channelMeta, faNum } from '../lib/utils';
import CommandPalette from './CommandPalette';

const NAV = [
  { to: '/', label: 'داشبورد', icon: Icon.dashboard, end: true },
  { to: '/inbox', label: 'صندوق ورودی', icon: Icon.inbox, badge: 'unread' as const },
  { to: '/channels', label: 'کانال‌ها', icon: Icon.channels },
  { to: '/contacts', label: 'مخاطبین', icon: Icon.contacts },
  { to: '/labels', label: 'برچسب‌ها', icon: Icon.labels },
  { to: '/reports', label: 'گزارش‌ها', icon: Icon.reports },
  { to: '/team', label: 'کاربران', icon: Icon.team },
  { to: '/settings', label: 'تنظیمات', icon: Icon.settings },
];

export default function AppLayout() {
  const { user, org, orgs, switchOrg, logout, setOrgs } = useSession();
  const { theme, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unread, setUnread] = useState(0);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [workspaceMenu, setWorkspaceMenu] = useState(false);
  const [newWorkspace, setNewWorkspace] = useState('');
  const [creating, setCreating] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    setWorkspaceMenu(false);
  }, [location.pathname]);

  /* unread badge polling */
  useEffect(() => {
    if (!org) return;
    let cancelled = false;
    const load = () =>
      api.stats(org.org_id)
        .then((s) => { if (!cancelled) setUnread(s.unread || 0); })
        .catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [org?.org_id]);

  /* keyboard: ctrl+k opens palette */
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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
    <div className="flex h-full min-h-screen bg-slate-50 dark:bg-ink-900">
      {/* ---------- Sidebar ---------- */}
      <aside
        className={`fixed inset-y-0 right-0 z-40 flex w-[248px] shrink-0 flex-col border-l border-slate-200 bg-white transition-all duration-200
                    dark:border-white/[.06] dark:bg-ink-800
                    lg:static lg:translate-x-0 ${collapsed ? 'lg:w-[76px]' : ''}
                    ${mobileOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}`}
      >
        {/* brand */}
        <div className={`flex items-center gap-2.5 px-4 py-4 ${collapsed ? 'lg:justify-center' : ''}`}>
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-lg shadow-brand-600/30">
            <span className="text-sm font-black">◉</span>
          </div>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-bold text-slate-900 dark:text-white">همراه پیام</div>
              <div className="text-[10px] text-slate-400">مدیریت پیام‌رسان‌ها</div>
            </div>
          )}
        </div>

        {/* workspace switcher */}
        <div className={`relative px-3 ${collapsed ? 'lg:px-2' : ''}`}>
          <button
            onClick={() => setWorkspaceMenu((o) => !o)}
            className={`flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-right transition hover:border-slate-300 hover:bg-slate-100
                        dark:border-white/[.08] dark:bg-white/[.04] dark:hover:bg-white/[.07] ${collapsed ? 'lg:justify-center' : ''}`}
          >
            <div className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-brand-600/10 text-brand-600 dark:bg-brand-500/20 dark:text-brand-300">
              <Icon.building className="h-3.5 w-3.5" />
            </div>
            {!collapsed && (
              <>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">{org?.org_name}</div>
                  <div className="text-[9px] text-slate-400">{ROLE_LABEL[org?.role || ''] || ''}</div>
                </div>
                <Icon.chevronDown className="h-3 w-3 shrink-0 text-slate-400" />
              </>
            )}
          </button>

          {workspaceMenu && (
            <div className="animate-pop absolute inset-x-3 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-ink-700">
              <div className="max-h-52 overflow-y-auto p-1">
                {orgs.map((o) => (
                  <button
                    key={o.org_id}
                    onClick={() => { switchOrg(o.org_id); setWorkspaceMenu(false); }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-right text-[11px] transition hover:bg-slate-100 dark:hover:bg-white/10 ${
                      o.org_id === org?.org_id ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200' : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="truncate">{o.org_name}</span>
                    <span className="shrink-0 text-[9px] opacity-60">{ROLE_LABEL[o.role]}</span>
                  </button>
                ))}
              </div>
              <div className="border-t border-slate-100 p-1.5 dark:border-white/[.07]">
                <div className="flex gap-1">
                  <input
                    className="input h-7 px-2 py-0 text-[10px]"
                    placeholder="سازمان جدید..."
                    value={newWorkspace}
                    onChange={(e) => setNewWorkspace(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && createWorkspace()}
                  />
                  <button className="btn-primary h-7 rounded-lg px-2" onClick={createWorkspace} disabled={creating}>
                    <Icon.plus className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* nav */}
        <nav className="mt-3 flex-1 space-y-0.5 overflow-y-auto px-2 pb-3">
          {NAV.map((item) => {
            const IconCmp = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''} ${collapsed ? 'lg:justify-center' : ''}`}
              >
                <IconCmp className="h-[18px] w-[18px] shrink-0" />
                {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                {!collapsed && item.badge === 'unread' && unread > 0 && (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand-600 px-1 text-[9px] font-bold text-white">
                    {faNum(unread)}
                  </span>
                )}
              </NavLink>
            );
          })}

          {user?.isPlatformAdmin && (
            <>
            <NavLink
              to="/admin"
              end
              title="پنل مدیر پلتفرم"
              className={({ isActive }) => `sidebar-link ${isActive ? 'sidebar-link-active' : ''} ${collapsed ? 'lg:justify-center' : ''}`}
            >
              <Icon.shield className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span className="flex-1 truncate">مدیر پلتفرم</span>}
            </NavLink>

            <NavLink
              to="/admin/danger"
              title="پاکسازی کامل و بکاپ"
              className={({ isActive }) => `sidebar-link text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300 ${isActive ? 'bg-rose-50 text-rose-700 hover:bg-rose-50 dark:bg-rose-500/15 dark:text-rose-200' : ''} ${collapsed ? 'lg:justify-center' : ''}`}
            >
              <Icon.trash className="h-[18px] w-[18px] shrink-0" />
              {!collapsed && <span className="flex-1 truncate">پاکسازی کامل</span>}
            </NavLink>
            </>
          )}
        </nav>

        {/* footer */}
        <div className="border-t border-slate-100 p-2.5 dark:border-white/[.06]">
          <div className={`flex items-center gap-2 ${collapsed ? 'lg:flex-col' : ''}`}>
            <Avatar name={user?.name} id={user?.id} size="sm" status="online" />
            {!collapsed && (
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[11px] font-semibold text-slate-800 dark:text-slate-100">{user?.name}</div>
                <div className="truncate text-[9px] text-slate-400">{user?.email}</div>
              </div>
            )}
            <div className={`flex gap-0.5 ${collapsed ? 'lg:flex-col' : ''}`}>
              <button
                onClick={toggle}
                title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                {theme === 'dark' ? <Icon.sun className="h-4 w-4" /> : <Icon.moon className="h-4 w-4" />}
              </button>
              <button
                onClick={() => logout()}
                title="خروج"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15"
              >
                <Icon.logout className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {mobileOpen && <div className="fixed inset-0 z-30 bg-slate-900/40 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)} />}

      {/* ---------- Main ---------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-2 border-b border-slate-200 bg-white/85 px-3 py-2 backdrop-blur-xl dark:border-white/[.06] dark:bg-ink-800/85 lg:px-5">
          <button className="btn-ghost btn-icon lg:hidden" onClick={() => setMobileOpen(true)} aria-label="منو">
            <Icon.menu className="h-4 w-4" />
          </button>
          <button
            className="btn-ghost btn-icon hidden lg:flex"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? 'باز کردن منو' : 'جمع کردن منو'}
          >
            <Icon.chevronLeft className={`h-4 w-4 transition-transform ${collapsed ? 'rotate-180' : ''}`} />
          </button>

          <button
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-[11px] text-slate-400 transition hover:border-slate-300 hover:bg-white dark:border-white/[.08] dark:bg-white/[.04] dark:hover:bg-white/[.07] lg:max-w-md"
          >
            <Icon.search className="h-3.5 w-3.5" />
            <span className="flex-1 text-right">جستجوی گفتگو، مخاطب، پیام...</span>
            <kbd className="hidden rounded border border-slate-200 px-1.5 py-0.5 font-sans text-[9px] text-slate-400 dark:border-white/10 lg:block">Ctrl K</kbd>
          </button>

          <div className="mr-auto flex items-center gap-1">
            <NavLink to="/inbox" className="relative rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10" title="پیام‌های خوانده‌نشده">
              <Icon.bell className="h-[18px] w-[18px]" />
              {unread > 0 && (
                <span className="absolute -top-0.5 left-0 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                  {unread > 99 ? '99+' : faNum(unread)}
                </span>
              )}
            </NavLink>
            <button
              onClick={toggle}
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/10"
              title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
            >
              {theme === 'dark' ? <Icon.sun className="h-[18px] w-[18px]" /> : <Icon.moon className="h-[18px] w-[18px]" />}
            </button>
            <div className="mx-1 hidden h-6 w-px bg-slate-200 dark:bg-white/10 sm:block" />
            <div className="hidden items-center gap-2 sm:flex">
              <Avatar name={user?.name} id={user?.id} size="sm" />
              <div className="leading-tight">
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-100">{user?.name}</div>
                <div className="text-[9px] text-slate-400">{org?.org_name}</div>
              </div>
            </div>
          </div>
        </header>

        <main className="min-h-0 flex-1">
          <Outlet />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
