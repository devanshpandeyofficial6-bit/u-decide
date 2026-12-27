// Public API endpoints only — NO secrets or private keys are ever stored in the frontend.
// Behind the Nginx load-balancing gateway, defaults use same-origin relative paths (/api/*).
// In local Vite dev, set VITE_USERS_API / VITE_LISTINGS_API / VITE_CHAT_API or rely on Vite proxy.

export const API = {
  users: import.meta.env.VITE_USERS_API || '/api/users',
  listings: import.meta.env.VITE_LISTINGS_API || '/api/listings',
  chat: import.meta.env.VITE_CHAT_API || '/api/chat',
};

const AUTH_KEY = 'udecide_auth';
const PREV_AUTH_KEY = 'molbhaav_auth';
const LEGACY_AUTH_KEY = 'tagg_auth';
const DEFAULT_TIMEOUT_MS = 20000;

export function getCookie(name) {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getAuth() {
  try {
    const raw = localStorage.getItem(AUTH_KEY) || localStorage.getItem(PREV_AUTH_KEY) || localStorage.getItem(LEGACY_AUTH_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function isCrossOriginUrl(url) {
  if (typeof window === 'undefined') return false;
  try {
    return new URL(url, window.location.origin).origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function setAuth(auth) {
  // On same-origin deployments, rely strictly on the HttpOnly session cookie.
  // On cross-origin multi-service hosts (e.g. separate *.onrender.com subdomains on the Public Suffix List),
  // browsers will not share cookies across services, so keep the short-lived session token for Bearer auth.
  const crossOrigin = isCrossOriginUrl(API.users) || isCrossOriginUrl(API.listings) || isCrossOriginUrl(API.chat);
  const existing = getAuth();
  const safe = {
    id: auth.id,
    name: auth.name,
    email: auth.email,
    role: auth.role || 'user',
    mode: auth.mode ?? null,
    wallet_address: auth.wallet_address ?? existing?.wallet_address ?? null,
    csrfToken: auth.csrfToken || null,
    ...(crossOrigin ? { token: auth.token || existing?.token || null } : {}),
  };
  localStorage.setItem(AUTH_KEY, JSON.stringify(safe));
  localStorage.removeItem(PREV_AUTH_KEY);
  localStorage.removeItem(LEGACY_AUTH_KEY);
}

export function clearAuth() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(PREV_AUTH_KEY);
  localStorage.removeItem(LEGACY_AUTH_KEY);
}

export function isLoggedIn() {
  return Boolean(getAuth()?.id);
}

export function createIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function securityHeaders(method, url, extraHeaders = {}) {
  const headers = { ...extraHeaders };
  const auth = getAuth();

  // When talking to a separate service origin (e.g. *.onrender.com), cookies cannot cross services,
  // so attach the short-lived Bearer token issued at login/register.
  if (isCrossOriginUrl(url) && auth?.token && !headers.Authorization && !headers.authorization) {
    headers.Authorization = `Bearer ${auth.token}`;
  }

  const upper = (method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(upper)) {
    const csrf = getCookie('mb_csrf') || auth?.csrfToken;
    if (csrf && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = csrf;
    }
  }
  return headers;
}

export class ApiError extends Error {
  constructor(message, status, code = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiFetch(url, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    signal: externalSignal,
    idempotent = false,
    retries,
    ...rest
  } = options;

  const method = (rest.method || 'GET').toUpperCase();
  const maxRetries = typeof retries === 'number' ? retries : (method === 'GET' ? 1 : 0);

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const headers = {
      ...(rest.body && !(rest.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(idempotent && !rest.headers?.['Idempotency-Key'] ? { 'Idempotency-Key': createIdempotencyKey() } : {}),
      ...securityHeaders(method, url, rest.headers || {}),
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), timeoutMs);

    const onExternalAbort = () => controller.abort(externalSignal?.reason);
    if (externalSignal) {
      if (externalSignal.aborted) {
        clearTimeout(timeoutId);
        throw externalSignal.reason || new DOMException('Aborted', 'AbortError');
      }
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }

    let res;
    try {
      res = await fetch(url, {
        ...rest,
        method,
        headers,
        credentials: 'include', // Sends HttpOnly mb_session cookie automatically
        signal: controller.signal,
      });
    } catch (err) {
      clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
      if (err?.name === 'AbortError' && externalSignal?.aborted) throw err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      if (err?.name === 'AbortError') {
        throw new ApiError('Server is taking a moment to wake up. Please try again.', 408, 'TIMEOUT');
      }
      throw new ApiError('We could not connect right now. Please try again in a moment.', 0, 'NETWORK');
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);
    }

    if (res.status === 204) return null;

    // Auto-retry transient cold-start / gateway blips once on safe GET requests
    if (attempt < maxRetries && [502, 503, 504].includes(res.status)) {
      await new Promise((r) => setTimeout(r, 900));
      continue;
    }

    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }

    if (!res.ok) {
      const message = (data && data.error) || (data && data.message) || `Request failed (${res.status})`;
      if (res.status === 401 && typeof window !== 'undefined' && !url.includes('/login') && !url.includes('/register')) {
        window.dispatchEvent(new CustomEvent('udecide:unauthorized', { detail: { message } }));
      }
      throw new ApiError(message, res.status, data?.code || null);
    }
    return data;
  }
}
