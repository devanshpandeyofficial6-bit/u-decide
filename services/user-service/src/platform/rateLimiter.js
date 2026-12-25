const rateLimit = require('express-rate-limit');
const { getRedis, isRedisReady } = require('./redis');

function buildStore(prefix) {
  if (process.env.REDIS_DISABLED === 'true') return undefined;
  try {
    const { RedisStore } = require('rate-limit-redis');
    const client = getRedis();
    if (!client) return undefined;
    return new RedisStore({
      prefix: `rl:${prefix}:`,
      sendCommand: async (...args) => {
        if (!isRedisReady()) throw new Error('Redis unavailable');
        return client.call(...args);
      },
    });
  } catch {
    return undefined;
  }
}

function createLimiter({ name, windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    passOnStoreError: true,
    store: buildStore(name),
    keyGenerator: (req) => req.user?.userId ? `u:${req.user.userId}` : req.ip,
    handler: (req, res) => {
      res.status(429).json({
        error: message || 'Too many requests — please slow down and try again shortly.',
        code: 'RATE_LIMITED',
      });
    },
  });
}

const apiLimiter = createLimiter({
  name: 'api',
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_API || 180),
  message: 'Rate limit exceeded. Please wait a minute.',
});

const authLimiter = createLimiter({
  name: 'auth',
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.RATE_LIMIT_AUTH || 20),
  message: 'Too many authentication attempts. Please try again in 15 minutes.',
});

const writeLimiter = createLimiter({
  name: 'write',
  windowMs: 60 * 1000,
  max: Number(process.env.RATE_LIMIT_WRITE || 40),
  message: 'Too many write requests. Please slow down.',
});

module.exports = { createLimiter, apiLimiter, authLimiter, writeLimiter };
