import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { API, apiFetch, getAuth, setAuth as persistAuth, clearAuth as wipeAuth, isCrossOriginUrl } from '../lib/api';

const AuthContext = createContext(null);
const PREVIEW_THEME_KEY = 'udecide_preview_theme';
const COLOR_SCHEME_KEY = 'udecide_color_scheme';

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
  const [colorScheme, setColorSchemeState] = useState(() => {
    try {
      const saved = localStorage.getItem(COLOR_SCHEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      return 'light';
    } catch {
      return 'light';
    }
  });

  // Active role theme automatically follows user mode
  const activeTheme = auth?.mode === 'seller'
    ? 'seller'
    : auth?.mode === 'buyer'
    ? 'buyer'
    : previewTheme;

  const isDark = colorScheme === 'dark';

  // Apply data-role + data-theme + dynamic favicon & theme-color on <html>
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-role', activeTheme);
    root.setAttribute('data-theme', colorScheme);
    root.style.colorScheme = colorScheme;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      if (colorScheme === 'dark') {
        meta.setAttribute('content', activeTheme === 'seller' ? '#1F0A10' : '#0E1915');
      } else {
        meta.setAttribute('content', activeTheme === 'seller' ? '#FAF5F4' : '#F4F0E8');
      }
    }

    // Swap browser tab favicons to match Buyer / Seller icon
    const prefix = activeTheme === 'seller' ? 'h2-seller-icon' : 'h2-buyer-icon';
    document.querySelectorAll('[data-dynamic-favicon]').forEach((link) => {
      const sz = link.getAttribute('data-dynamic-favicon');
      link.setAttribute('href', `/icons/${prefix}-${sz}.png`);
    });
  }, [activeTheme, colorScheme]);

  const toggleColorScheme = useCallback(() => {
    setColorSchemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(COLOR_SCHEME_KEY, next); } catch { /* ignore */ }
      return next;
    });
  }, []);

  // Automatically clear stale/expired sessions if any protected API returns 401
  useEffect(() => {
    const onUnauthorized = () => {
      wipeAuth();
      setAuthState(null);
    };
    window.addEventListener('udecide:unauthorized', onUnauthorized);
    return () => window.removeEventListener('udecide:unauthorized', onUnauthorized);
  }, []);

  // Keep session profile fresh with cookie / Bearer verification on load
  useEffect(() => {
    const existing = getAuth();
    if (!existing?.id) return;
    const crossOrigin = isCrossOriginUrl(API.users) || isCrossOriginUrl(API.listings) || isCrossOriginUrl(API.chat);
    // Clear stale pre-fix cross-origin sessions that have no Bearer token so the user logs in cleanly once
    if (crossOrigin && !existing.token) {
      wipeAuth();
      setAuthState(null);
      return;
    }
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
          wallet_address: me.wallet_address || null,
          csrfToken: existing.csrfToken || null,
          token: existing.token || null,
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
      wallet_address: me.wallet_address || null,
      csrfToken: res.csrfToken || null,
      token: res.token || null,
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
      token: res.token || null,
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

  const linkWallet = useCallback(async (walletAddress) => {
    const updated = await apiFetch(`${API.users}/wallet`, {
      method: 'PATCH',
      body: JSON.stringify({ walletAddress }),
    });
    setAuthState((prev) => {
      if (!prev) return prev;
      const next = { ...prev, wallet_address: updated.wallet_address || null };
      persistAuth(next);
      return next;
    });
    return updated.wallet_address || null;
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
        colorScheme,
        isDark,
        toggleColorScheme,
        setPreviewTheme,
        login,
        register,
        logout,
        setMode,
        linkWallet,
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
