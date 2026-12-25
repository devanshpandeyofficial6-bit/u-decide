import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { API, apiFetch, getAuth, setAuth as persistAuth, clearAuth as wipeAuth } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(() => getAuth());

  // Keep session profile fresh with HttpOnly cookie verification on load
  useEffect(() => {
    const existing = getAuth();
    if (!existing?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const me = await apiFetch(`${API.users}/me`);
        if (cancelled) return;
        const merged = {
          id: me.id,
          name: me.name,
          email: me.email,
          role: me.role || 'user',
          mode: existing.mode ?? null,
          csrfToken: existing.csrfToken || null,
        };
        persistAuth(merged);
        setAuthState(merged);
      } catch (err) {
        if (!cancelled && err.status === 401) {
          wipeAuth();
          setAuthState(null);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const login = useCallback(async (email, password) => {
    const res = await apiFetch(`${API.users}/login`, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    const me = res.user || await apiFetch(`${API.users}/me`);
    const nextAuth = {
      id: me.id,
      name: me.name,
      email: me.email,
      role: me.role || 'user',
      mode: null,
      csrfToken: res.csrfToken || null,
    };
    persistAuth(nextAuth);
    setAuthState(nextAuth);
    return nextAuth;
  }, []);

  const register = useCallback(async (name, email, password) => {
    const res = await apiFetch(`${API.users}/register`, {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
      idempotent: true,
    });
    const nextAuth = {
      id: res.id,
      name: res.name,
      email: res.email,
      role: res.role || 'user',
      mode: null,
      csrfToken: res.csrfToken || null,
    };
    persistAuth(nextAuth);
    setAuthState(nextAuth);
    return nextAuth;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch(`${API.users}/logout`, { method: 'POST' });
    } catch {
      // clear local state regardless
    }
    wipeAuth();
    setAuthState(null);
  }, []);

  const setMode = useCallback((mode) => {
    setAuthState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mode };
      persistAuth(next);
      return next;
    });
  }, []);

  return (
    <AuthContext.Provider
      value={{
        auth,
        isLoggedIn: Boolean(auth?.id),
        mode: auth?.mode || null,
        role: auth?.role || 'user',
        login,
        register,
        logout,
        setMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
