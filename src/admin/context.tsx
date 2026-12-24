import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { errorText } from './format';
import type { AdminPage, AdminStats } from './types';

export interface AdminContextValue {
  stats: AdminStats | null;
  /** Goes up when something changed, so every open list loads again. */
  version: number;
  refresh: () => void;
  navigate: (page: AdminPage, query?: string) => void;
  openUser: (id: string) => void;
  toast: (message: string, isError?: boolean) => void;
}

export const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error('useAdmin needs AdminContext');
  return value;
}

/** Runs one change: says how it went, and loads the lists again. True when it worked. */
export function useAction() {
  const { toast, refresh } = useAdmin();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (change: () => Promise<unknown>, done: string): Promise<boolean> => {
    setBusy(true);
    try {
      await change();
      toast(done);
      refresh();
      return true;
    } catch (err) {
      toast(errorText(err), true);
      return false;
    } finally {
      setBusy(false);
    }
  }, [toast, refresh]);
  return { busy, run };
}

export interface Loaded<T> { data: T | null; error: string; loading: boolean; reload: () => void }

/** Loads again when `key` or the version changes. Old data of the same key stays on screen meanwhile. */
export function useLoad<T>(key: string, load: () => Promise<T>): Loaded<T> {
  const { version } = useAdmin();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; data: T | null; error: string; loading: boolean }>(
    { key, data: null, error: '', loading: true },
  );
  useEffect(() => {
    let current = true;
    setState((s) => ({ key, data: s.key === key ? s.data : null, error: '', loading: true }));
    load().then(
      (data) => { if (current) setState({ key, data, error: '', loading: false }); },
      (err) => { if (current) setState((s) => ({ ...s, error: errorText(err), loading: false })); },
    );
    return () => { current = false; };
    // `key` stands for everything that `load` uses.
  }, [key, version, attempt]);
  return { ...state, reload: () => setAttempt((n) => n + 1) };
}
