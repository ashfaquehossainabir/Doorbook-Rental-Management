import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api';
import { useLive } from '../context/Live';

// Loads a path and loads it again whenever something in the app is saved.
export function useApi(path) {
  const { version } = useLive();
  const [state, setState] = useState({ data: null, error: null, path: null });
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    const control = new AbortController();
    api(path, { signal: control.signal })
      .then((data) => {
        if (!control.signal.aborted) setState({ data, error: null, path });
      })
      .catch((error) => {
        if (!control.signal.aborted) setState((s) => ({ data: s.path === path ? s.data : null, error, path }));
      });
    return () => control.abort();
  }, [path, version, tries]);
  const reload = useCallback(() => setTries((n) => n + 1), []);
  return { data: state.data, error: state.error, loading: Boolean(path) && state.path !== path, reload };
}

export function useDebounced(value, ms = 250) {
  const [slow, setSlow] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSlow(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return slow;
}

export function useMedia(rule) {
  const [match, setMatch] = useState(() => matchMedia(rule).matches);
  useEffect(() => {
    const m = matchMedia(rule);
    const on = () => setMatch(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [rule]);
  return match;
}

export function useTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} · Doorbook` : 'Doorbook';
  }, [title]);
}

// Runs a save once at a time and keeps its error for the form to show.
export function useSave(action) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const run = async (...args) => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      return await action(...args);
    } catch (err) {
      setError(err.message);
      return undefined;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { run, busy, error, setError };
}
