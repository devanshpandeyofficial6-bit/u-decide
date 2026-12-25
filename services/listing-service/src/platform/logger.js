const crypto = require('crypto');

const SERVICE_NAME = process.env.SERVICE_NAME || 'molbhaav-service';
const INSTANCE_ID = process.env.HOSTNAME || crypto.randomBytes(4).toString('hex');
const LOG_LEVEL = (process.env.LOG_LEVEL || 'info').toLowerCase();

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, fatal: 50 };
const CURRENT_LEVEL = LEVELS[LOG_LEVEL] ?? LEVELS.info;

const REDACT_KEYS = new Set([
  'password', 'password_hash', 'passwordHash', 'token', 'accessToken', 'refreshToken',
  'authorization', 'cookie', 'set-cookie', 'secret', 'jwt_secret', 'stripe_secret_key',
  'aws_secret_access_key', 'aws_access_key_id', 'x-api-key',
]);

function redact(value, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACT_KEYS.has(k.toLowerCase())) {
        out[k] = '[REDACTED]';
      } else if (v instanceof Error) {
        out[k] = { name: v.name, message: v.message, stack: v.stack };
      } else {
        out[k] = redact(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function writeLog(level, msg, meta = {}) {
  if ((LEVELS[level] ?? 20) < CURRENT_LEVEL) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: SERVICE_NAME,
    instance: INSTANCE_ID,
    msg,
    ...redact(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error' || level === 'fatal') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}

const logger = {
  debug: (msg, meta) => writeLog('debug', msg, meta),
  info: (msg, meta) => writeLog('info', msg, meta),
  warn: (msg, meta) => writeLog('warn', msg, meta),
  error: (msg, meta) => writeLog('error', msg, meta),
  fatal: (msg, meta) => writeLog('fatal', msg, meta),
};

function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  const requestId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = String(requestId);
  res.setHeader('X-Request-Id', req.requestId);

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const path = req.originalUrl ? req.originalUrl.split('?')[0] : req.url;
    if (path === '/health' || path === '/health/live' || path === '/metrics') return;
    logger.info('http_request', {
      requestId: req.requestId,
      traceId: req.traceId || null,
      method: req.method,
      path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.userId || null,
      cache: res.getHeader('X-Cache') || undefined,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  });

  next();
}

module.exports = { logger, requestLogger };
