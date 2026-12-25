const { logger } = require('./logger');
const { recordCacheHit, recordCacheMiss } = require('./metrics');
const { CircuitBreaker } = require('./circuitBreaker');

const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const redisBreaker = new CircuitBreaker('redis', {
  failureThreshold: 4,
  cooldownMs: 15000,
  timeoutMs: 1500,
});

let client = null;
let connected = false;

function getRedis() {
  if (client) return client;
  if (process.env.REDIS_DISABLED === 'true') return null;

  let Redis;
  try {
    Redis = require('ioredis');
  } catch (err) {
    logger.warn('ioredis_not_installed', { error: err.message });
    return null;
  }

  client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 3000,
    commandTimeout: 1500,
    retryStrategy(times) {
      if (times > 10) return null;
      return Math.min(times * 250, 3000);
    },
  });

  client.on('connect', () => {
    connected = true;
    logger.info('redis_connected', { url: REDIS_URL.replace(/:[^:@]+@/, ':***@') });
  });
  client.on('ready', () => { connected = true; });
  client.on('error', (err) => {
    connected = false;
    logger.debug('redis_error', { error: err.message });
  });
  client.on('close', () => { connected = false; });

  return client;
}

function isRedisReady() {
  return Boolean(client && connected && client.status === 'ready');
}

async function cacheGet(key) {
  if (!isRedisReady()) {
    recordCacheMiss();
    return null;
  }
  return redisBreaker.exec(
    async () => {
      const raw = await client.get(key);
      if (raw === null) {
        recordCacheMiss();
        return null;
      }
      recordCacheHit();
      return JSON.parse(raw);
    },
    () => {
      recordCacheMiss();
      return null;
    }
  );
}

async function cacheSet(key, value, ttlSeconds = 60) {
  if (!isRedisReady()) return false;
  return redisBreaker.exec(
    async () => {
      await client.set(key, JSON.stringify(value), 'EX', ttlSeconds);
      return true;
    },
    () => false
  );
}

async function cacheDel(key) {
  if (!isRedisReady()) return false;
  return redisBreaker.exec(
    async () => {
      await client.del(key);
      return true;
    },
    () => false
  );
}

async function cacheDelPattern(pattern) {
  if (!isRedisReady()) return 0;
  return redisBreaker.exec(
    async () => {
      let cursor = '0';
      let deleted = 0;
      do {
        const [nextCursor, keys] = await client.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length) {
          await client.del(...keys);
          deleted += keys.length;
        }
      } while (cursor !== '0');
      return deleted;
    },
    () => 0
  );
}

async function closeRedis() {
  if (client) {
    try {
      await client.quit();
    } catch {
      client.disconnect();
    }
    client = null;
    connected = false;
  }
}

module.exports = {
  getRedis,
  isRedisReady,
  cacheGet,
  cacheSet,
  cacheDel,
  cacheDelPattern,
  closeRedis,
  redisBreaker,
};
