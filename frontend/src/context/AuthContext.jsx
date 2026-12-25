import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { API, apiFetch, getAuth, setAuth as persistAuth, clearAuth as wipeAuth } from '../lib/api';

const AuthContext = createContext(null);
const PREVIEW_THEME_KEY = 'udecide_preview_theme';

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(() => getAuth());
  const [previewTheme, setPreviewThemeState] = useState(() => {
    try {
      const saved = localStorage.getItem(PREVIEW_THEME_KEY);
      return saved === 'seller' ? 'seller' : 'buyer';
    } catch {
      return 'buyer';
    }
  });

  // Active theme automatically follows user mode (seller -> amber, buyer -> teal)
  const activeTheme = auth?.mode === 'seller'
    ? 'seller'
    : auth?.mode === 'buyer'
    ? 'buyer'
    : previewTheme;

  // Apply data-role attribute on <html> so the entire app's palette shifts smoothly
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-role', activeTheme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', activeTheme === 'seller' ? '#D97706' : '#0F766E');
    }
  }, [activeTheme]);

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
    if (mode === 'buyer' || mode === 'seller') {
      setPreviewThemeState(mode);
      try { localStorage.setItem(PREVIEW_THEME_KEY, mode); } catch { /* ignore */ }
    }
    setAuthState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, mode };
      persistAuth(next);
      return next;
    });
  }, []);

  const setPreviewTheme = useCallback((theme) => {
    if (theme !== 'buyer' && theme !== 'seller') return;
    setPreviewThemeState(theme);
    try { localStorage.setItem(PREVIEW_THEME_KEY, theme); } catch { /* ignore */ }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        auth,
        isLoggedIn: Boolean(auth?.id),
        mode: auth?.mode || null,
        role: auth?.role || 'user',
        activeTheme,
        setPreviewTheme,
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
