import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, auth, type Org, type User } from './api';

type SessionState = {
  user: User | null;
  orgs: Org[];
  org: Org | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (body: { email: string; name: string; password: string; orgName?: string }) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (confirmText: string, password: string) => Promise<void>;
  switchOrg: (orgId: number) => void;
  setOrgs: (orgs: Org[]) => void;
};

const Ctx = createContext<SessionState | null>(null);
const ORG_KEY = 'hp_org';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<number | null>(() => {
    const stored = localStorage.getItem(ORG_KEY);
    return stored ? Number(stored) : null;
  });
  const [loading, setLoading] = useState(true);

  function applySession(payload: { user: User; orgs: Org[]; activeOrgId: number | null }) {
    setUser(payload.user);
    setOrgs(payload.orgs);
    const stored = localStorage.getItem(ORG_KEY);
    const candidate = payload.orgs.find((o) => o.org_id === Number(stored))?.org_id ?? payload.activeOrgId ?? payload.orgs[0]?.org_id ?? null;
    setActiveOrgId(candidate);
    if (candidate) localStorage.setItem(ORG_KEY, String(candidate));
  }

  async function refresh() {
    if (!auth.token) {
      setUser(null);
      setOrgs([]);
      setLoading(false);
      return;
    }
    try {
      const payload = await api.me();
      applySession(payload);
    } catch {
      auth.set(null);
      setUser(null);
      setOrgs([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const value = useMemo<SessionState>(() => {
    const org = orgs.find((o) => o.org_id === activeOrgId) ?? orgs[0] ?? null;
    return {
      user,
      orgs,
      org,
      loading,
      refresh,
      setOrgs,
      switchOrg(orgId: number) {
        localStorage.setItem(ORG_KEY, String(orgId));
        setActiveOrgId(orgId);
      },
      async login(email, password) {
        const payload = await api.login(email, password);
        auth.set(payload.token);
        if (payload.orgs?.[0]) localStorage.setItem(ORG_KEY, String(payload.orgs[0].org_id));
        applySession({ user: payload.user, orgs: payload.orgs, activeOrgId: payload.activeOrgId });
      },
      async register(body) {
        const payload = await api.register(body);
        auth.set(payload.token);
        if (payload.orgs?.[0]) localStorage.setItem(ORG_KEY, String(payload.orgs[0].org_id));
        applySession({ user: payload.user, orgs: payload.orgs, activeOrgId: payload.activeOrgId });
      },
      async deleteAccount(confirmText: string, password: string) {
        await (await import('./api')).api.deleteMe({ confirm: confirmText, password });
        auth.set(null);
        localStorage.removeItem(ORG_KEY);
        setUser(null);
        setOrgs([]);
        setActiveOrgId(null);
      },
      async logout() {
        try { await api.logout(); } catch { /* ignore */ }
        auth.set(null);
        localStorage.removeItem(ORG_KEY);
        setUser(null);
        setOrgs([]);
        setActiveOrgId(null);
      },
    };
  }, [user, orgs, activeOrgId, loading]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}
