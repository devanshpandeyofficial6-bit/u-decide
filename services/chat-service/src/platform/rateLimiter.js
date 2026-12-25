const rateLimit = require('express-rate-limit');
const { logger } = require('./logger');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
let sharedRlClient = null;

function getRateLimitRedis() {
  if (process.env.REDIS_DISABLED === 'true') return null;
  if (!sharedRlClient) {
    try {
      const Redis = require('ioredis');
      sharedRlClient = new Redis(REDIS_URL, {
        enableOfflineQueue: true,
        maxRetriesPerRequest: 3,
        connectTimeout: 5000,
        commandTimeout: 3000,
        retryStrategy(times) {
          return Math.min(times * 250, 3000);
        },
      });
      sharedRlClient.on('error', (err) => {
        logger.debug('ratelimit_redis_error', { error: err.message });
      });
    } catch {
      return null;
    }
  }
  return sharedRlClient;
}

function buildStore(prefix) {
  const client = getRateLimitRedis();
  if (!client) return undefined;
  try {
    const { RedisStore } = require('rate-limit-redis');
    return new RedisStore({
      prefix: `rl:${prefix}:`,
      sendCommand: (...args) => client.call(...args),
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
