import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useAuth } from './context/Auth';
import { LandlordShell, TenantShell } from './components/Shell';
import { Button, Empty, Loading } from './components/ui';
import { Login, Signup, Forgot, Reset, Join } from './pages/Auth';
import Home from './pages/Home';

const Properties = lazy(() => import('./pages/Properties'));
const PropertyPage = lazy(() => import('./pages/PropertyPage'));
const Tenants = lazy(() => import('./pages/Tenants'));
const TenantPage = lazy(() => import('./pages/TenantPage'));
const Charges = lazy(() => import('./pages/Charges'));
const Payments = lazy(() => import('./pages/Payments'));
const Repairs = lazy(() => import('./pages/Repairs'));
const Expenses = lazy(() => import('./pages/Expenses'));
const Notices = lazy(() => import('./pages/Notices'));
const Reports = lazy(() => import('./pages/Reports'));
const Settings = lazy(() => import('./pages/Settings'));
const PortalHome = lazy(() => import('./pages/Portal').then((m) => ({ default: m.PortalHome })));
const PortalMoney = lazy(() => import('./pages/Portal').then((m) => ({ default: m.PortalMoney })));
const PortalRepairs = lazy(() => import('./pages/Portal').then((m) => ({ default: m.PortalRepairs })));
const PortalLease = lazy(() => import('./pages/Portal').then((m) => ({ default: m.PortalLease })));

// Going from one tenant or property straight to another starts the page fresh.
const PerId = ({ page: Page }) => <Page key={useParams().id} />;
const Splash = () => <div className="splash"><Loading rows={3} /></div>;
const Lost = () => <Empty title="This page does not exist" text="The link may be old or mistyped." />;

function Private() {
  const { user, isTenant, state, load } = useAuth();
  const location = useLocation();
  if (state === 'loading') return <Splash />;
  if (state === 'offline') return <div className="splash"><Empty title="Could not reach the server" text="It may be starting up. Wait a moment, then try again."><Button variant="primary" onClick={load}>Try again</Button></Empty></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return isTenant ? <TenantShell /> : <LandlordShell />;
}
function Guest() {
  const { user, state, returning } = useAuth();
  const location = useLocation();
  if (state === 'loading') return <Splash />;
  return user ? <Navigate to={(returning && location.state?.from) || '/'} replace /> : <Outlet />;
}

export default function App() {
  const { isTenant } = useAuth();
  return (
    <Suspense fallback={<Splash />}>
      <Routes>
        <Route path="/reset-password" element={<Reset />} />
        <Route path="/join/:token" element={<Join />} />
        <Route element={<Guest />}>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/forgot-password" element={<Forgot />} />
        </Route>
        <Route element={<Private />}>
          {isTenant ? (
            <>
              <Route index element={<PortalHome />} />
              <Route path="payments" element={<PortalMoney />} />
              <Route path="repairs" element={<PortalRepairs />} />
              <Route path="lease" element={<PortalLease />} />
            </>
          ) : (
            <>
              <Route index element={<Home />} />
              <Route path="properties" element={<Properties />} />
              <Route path="properties/:id" element={<PerId page={PropertyPage} />} />
              <Route path="tenants" element={<Tenants />} />
              <Route path="tenants/:id" element={<PerId page={TenantPage} />} />
              <Route path="rent" element={<Charges key="rent" group="rent" />} />
              <Route path="bills" element={<Charges key="bills" group="bills" />} />
              <Route path="payments" element={<Payments />} />
              <Route path="repairs" element={<Repairs />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="notices" element={<Notices />} />
              <Route path="reports" element={<Reports />} />
              <Route path="settings" element={<Settings />} />
            </>
          )}
          <Route path="*" element={<Lost />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
