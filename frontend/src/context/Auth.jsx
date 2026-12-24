import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, token } from '../lib/api';

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [account, setAccount] = useState(null); // the landlord's account; tenants get a short version
  const [state, setState] = useState(token.get() ? 'loading' : 'ready'); // loading | ready | offline

  const last = useRef(null); // who signed out: only they go back to the page they left
  const load = useCallback(() => {
    if (!token.get()) return setState('ready');
    setState('loading');
    return api('/auth/me')
      .then((r) => {
        setUser(r.user);
        setAccount(r.account);
        setState('ready');
      })
      .catch((err) => {
        if (err.status === 401) {
          token.clear();
          setState('ready');
        } else setState('offline'); // keep the session: only the connection failed
      });
  }, []);
  const signOut = useCallback(() => {
    token.clear();
    setUser((u) => { if (u) last.current = u._id; return null; });
    setAccount(null);
  }, []);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    window.addEventListener('doorbook:signed-out', signOut);
    return () => window.removeEventListener('doorbook:signed-out', signOut);
  }, [signOut]);
  const value = useMemo(
    () => ({
      user, account, state, load, signOut, setUser, setAccount,
      returning: !last.current || last.current === user?._id,
      isTenant: user?.role === 'tenant',
      signIn(session, remember) {
        token.set(session.token, remember);
        setUser(session.user);
        setAccount(session.account);
        setState('ready');
      },
    }),
    [user, account, state, load, signOut]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
