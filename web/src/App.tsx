import { Navigate, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from './lib/session';
import { Spinner } from './components/ui';
import AuthPage from './pages/Auth';
import AppLayout from './components/AppLayout';
import Dashboard from './pages/Dashboard';
import Inbox from './pages/Inbox';
import Channels from './pages/Channels';
import Contacts from './pages/Contacts';
import Team from './pages/Team';
import Settings from './pages/Settings';
import PlatformAdmin from './pages/PlatformAdmin';
import Labels from './pages/Labels';
import Reports from './pages/Reports';
import DangerZonePage from './pages/DangerZone';

function Protected() {
  const { user, loading } = useSession();
  if (loading) return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <AppLayout />;
}

function GuestOnly({ children }: { children: JSX.Element }) {
  const { user, loading } = useSession();
  if (loading) return <div className="grid h-full place-items-center"><Spinner /></div>;
  if (user) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/login" element={<GuestOnly><AuthPage mode="login" /></GuestOnly>} />
        <Route path="/register" element={<GuestOnly><AuthPage mode="register" /></GuestOnly>} />
        <Route element={<Protected />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/channels" element={<Channels />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/labels" element={<Labels />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/team" element={<Team />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/admin" element={<PlatformAdmin />} />
          <Route path="/admin/danger" element={<DangerZonePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SessionProvider>
  );
}
