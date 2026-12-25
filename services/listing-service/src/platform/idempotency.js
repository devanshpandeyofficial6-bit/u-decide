const crypto = require('crypto');
const { getRedis, isRedisReady } = require('./redis');

const TTL_SECONDS = 24 * 60 * 60;
const memoryFallback = new Map();

function hashBody(req) {
  const payload = JSON.stringify({
    method: req.method,
    path: req.originalUrl.split('?')[0],
    body: req.body || {},
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function pruneMemory() {
  if (memoryFallback.size < 500) return;
  const now = Date.now();
  for (const [k, v] of memoryFallback.entries()) {
    if (v.expiresAt < now) memoryFallback.delete(k);
  }
}

async function readRecord(key) {
  if (isRedisReady()) {
    try {
      const raw = await getRedis().get(key);
      return raw ? JSON.parse(raw) : null;
    } catch {
      // fall through
    }
  }
  const entry = memoryFallback.get(key);
  if (!entry || entry.expiresAt < Date.now()) {
    memoryFallback.delete(key);
    return null;
  }
  return entry.value;
}

async function writeRecord(key, value, ttlSec = TTL_SECONDS) {
  if (isRedisReady()) {
    try {
      await getRedis().set(key, JSON.stringify(value), 'EX', ttlSec);
      return;
    } catch {
      // fall through
    }
  }
  pruneMemory();
  memoryFallback.set(key, { value, expiresAt: Date.now() + ttlSec * 1000 });
}

function idempotency(scope = 'default') {
  return async (req, res, next) => {
    const rawKey = req.headers['idempotency-key'];
    if (!rawKey) return next();

    const keyVal = String(rawKey).trim();
    if (keyVal.length < 8 || keyVal.length > 128) {
      return res.status(400).json({ error: 'Idempotency-Key must be between 8 and 128 characters' });
    }

    const userPart = req.user?.userId || req.ip || 'anon';
    const redisKey = `idem:${scope}:${userPart}:${keyVal}`;
    const bodyHash = hashBody(req);

    const existing = await readRecord(redisKey);
    if (existing) {
      if (existing.bodyHash !== bodyHash) {
        return res.status(422).json({
          error: 'Idempotency-Key already used with a different request payload',
          code: 'IDEMPOTENCY_MISMATCH',
        });
      }
      if (existing.state === 'processing') {
        return res.status(409).json({
          error: 'A request with this Idempotency-Key is currently processing',
          code: 'IDEMPOTENCY_IN_PROGRESS',
        });
      }
      res.setHeader('X-Idempotent-Replay', 'true');
      return res.status(existing.status).json(existing.body);
    }

    await writeRecord(redisKey, { state: 'processing', bodyHash }, 60);

    const origJson = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode < 500) {
        writeRecord(redisKey, { state: 'done', bodyHash, status: res.statusCode, body }).catch(() => {});
      } else {
        memoryFallback.delete(redisKey);
        if (isRedisReady()) getRedis().del(redisKey).catch(() => {});
      }
      return origJson(body);
    };

    next();
  };
}

module.exports = { idempotency };
