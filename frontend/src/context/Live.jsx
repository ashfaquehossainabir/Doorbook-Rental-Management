// Shared popups. Any page can open a form, a repair or a receipt, and
// every page on screen refreshes after a save.
import { useLocation } from 'react-router-dom';
import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, useState } from 'react';

const views = {
  propertyForm: lazy(() => import('../components/PropertyForm')),
  unitForm: lazy(() => import('../components/UnitForm')),
  tenantForm: lazy(() => import('../components/TenantForm')),
  moveIn: lazy(() => import('../components/MoveIn')),
  leaseForm: lazy(() => import('../components/LeaseForm')),
  moveOut: lazy(() => import('../components/MoveOut')),
  invite: lazy(() => import('../components/Invite')),
  payment: lazy(() => import('../components/PaymentForm')),
  claim: lazy(() => import('../components/ClaimForm')),
  receipt: lazy(() => import('../components/Receipt')),
  statement: lazy(() => import('../components/Statement')),
  bill: lazy(() => import('../components/BillForm')),
  billSheet: lazy(() => import('../components/BillSheet')),
  repairForm: lazy(() => import('../components/RepairForm')),
  repair: lazy(() => import('../components/RepairDetail')),
  expense: lazy(() => import('../components/ExpenseForm')),
  notice: lazy(() => import('../components/NoticeForm')),
};

const Ctx = createContext({ version: 0 });
export const useLive = () => useContext(Ctx);

export function LiveProvider({ children }) {
  const [version, setVersion] = useState(0);
  const [popup, setPopup] = useState(null);
  const last = useRef(Date.now());
  // Going to another page, with the Back button too, closes a popup that belongs to this one.
  const { pathname } = useLocation();
  useEffect(() => setPopup(null), [pathname]);
  // Keeps an open tab current: new repair requests and payments show up without a reload.
  useEffect(() => {
    const refresh = (gap) => {
      if (document.hidden || Date.now() - last.current < gap) return;
      last.current = Date.now();
      setVersion((v) => v + 1);
    };
    const timer = setInterval(() => refresh(0), 60_000);
    const back = () => refresh(10_000);
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, []);
  const value = useMemo(
    () => ({
      version,
      touch: () => setVersion((v) => v + 1),
      open: (view, props = {}) => setPopup({ view, props, key: Date.now() }),
      close: () => setPopup(null),
    }),
    [version]
  );
  const View = popup && views[popup.view];
  return (
    <Ctx.Provider value={value}>
      {children}
      {View && (
        <Suspense fallback={null}>
          <View key={popup.key} {...popup.props} onClose={value.close} />
        </Suspense>
      )}
    </Ctx.Provider>
  );
}
