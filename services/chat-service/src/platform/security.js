const crypto = require('crypto');

const SESSION_COOKIE = 'mb_session';
const CSRF_COOKIE = 'mb_csrf';

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set in production');
    }
    return 'dev-secret-change-me';
  }
  return secret;
}

function getAllowedOrigins() {
  const envOrigins = process.env.ALLOWED_ORIGINS || process.env.FRONTEND_URL || '';
  const list = envOrigins
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.length === 0) {
    return ['http://localhost:8080', 'http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:8080', 'http://127.0.0.1:5173'];
  }
  return list;
}

function buildCorsOptions() {
  const allowed = getAllowedOrigins();
  return {
    origin(origin, cb) {
      if (!origin || allowed.includes(origin) || allowed.includes('*')) {
        return cb(null, true);
      }
      return cb(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'Idempotency-Key', 'X-Request-Id', 'traceparent'],
    exposedHeaders: ['X-Cache', 'X-Request-Id', 'X-Trace-Id', 'X-Idempotent-Replay', 'RateLimit-Remaining', 'RateLimit-Limit'],
    maxAge: 600,
  };
}

function getCookieOptions({ httpOnly = true, maxAgeMs = 2 * 60 * 60 * 1000 } = {}) {
  const isProd = process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
  return {
    httpOnly,
    secure: isProd,
    sameSite: process.env.COOKIE_SAME_SITE || 'lax',
    path: '/',
    maxAge: maxAgeMs,
  };
}

function issueAuthCookies(res, token) {
  const csrfToken = crypto.randomBytes(24).toString('hex');
  res.cookie(SESSION_COOKIE, token, getCookieOptions({ httpOnly: true, maxAgeMs: 2 * 60 * 60 * 1000 }));
  res.cookie(CSRF_COOKIE, csrfToken, getCookieOptions({ httpOnly: false, maxAgeMs: 2 * 60 * 60 * 1000 }));
  return csrfToken;
}

function clearAuthCookies(res) {
  const opts = getCookieOptions({ httpOnly: true, maxAgeMs: 0 });
  res.clearCookie(SESSION_COOKIE, opts);
  res.clearCookie(CSRF_COOKIE, { ...opts, httpOnly: false });
}

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.slice(7).trim(), source: 'bearer' };
  }
  if (req.cookies && req.cookies[SESSION_COOKIE]) {
    return { token: req.cookies[SESSION_COOKIE], source: 'cookie' };
  }
  return { token: null, source: null };
}

function verifyCsrfIfCookieAuth(req, res, source) {
  if (source !== 'cookie') return true;
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const cookieToken = req.cookies?.[CSRF_COOKIE];
  const headerToken = req.headers['x-csrf-token'];
  if (!cookieToken || !headerToken || cookieToken.length !== String(headerToken).length) {
    res.status(403).json({ error: 'Invalid or missing CSRF token', code: 'CSRF_INVALID' });
    return false;
  }
  const ok = crypto.timingSafeEqual(Buffer.from(cookieToken), Buffer.from(String(headerToken)));
  if (!ok) {
    res.status(403).json({ error: 'Invalid CSRF token', code: 'CSRF_INVALID' });
    return false;
  }
  return true;
}

function authenticate(req, res, next) {
  const { token, source } = extractToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
  }
  if (!verifyCsrfIfCookieAuth(req, res, source)) return;

  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role || 'user',
    };
    req.userId = decoded.userId;
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session', code: 'TOKEN_INVALID' });
  }
}

function optionalAuthenticate(req, _res, next) {
  const { token } = extractToken(req);
  if (!token) return next();
  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
      role: decoded.role || 'user',
    };
    req.userId = decoded.userId;
  } catch {
    // ignore invalid optional token
  }
  next();
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required', code: 'UNAUTHORIZED' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: 'Forbidden: insufficient permissions',
        code: 'FORBIDDEN',
      });
    }
    next();
  };
}

function parsePositiveInt(val, fallback = null) {
  if (val === undefined || val === null || val === '') return fallback;
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function parseNonNegativeNumber(val, fallback = null) {
  if (val === undefined || val === null || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

function escapeLike(str) {
  return String(str).replace(/[\\%_]/g, '\\$&');
}

function sanitizeText(str, maxLen = 500) {
  if (typeof str !== 'string') return '';
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

function parsePagination(query, defaultLimit = 12, maxLimit = 50) {
  const page = parsePositiveInt(query.page, 1) || 1;
  const rawLimit = parsePositiveInt(query.limit, defaultLimit) || defaultLimit;
  const limit = Math.min(Math.max(1, rawLimit), maxLimit);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

module.exports = {
  SESSION_COOKIE,
  CSRF_COOKIE,
  getJwtSecret,
  buildCorsOptions,
  getCookieOptions,
  issueAuthCookies,
  clearAuthCookies,
  authenticate,
  optionalAuthenticate,
  requireRole,
  parsePositiveInt,
  parseNonNegativeNumber,
  escapeLike,
  sanitizeText,
  parsePagination,
};
