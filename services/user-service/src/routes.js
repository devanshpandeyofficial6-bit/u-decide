const express = require('express');
const argon2 = require('argon2');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('./db');
const { cacheGet, cacheSet, cacheDel } = require('./platform/redis');
const { authLimiter, writeLimiter } = require('./platform/rateLimiter');
const { idempotency } = require('./platform/idempotency');
const { logger } = require('./platform/logger');
const {
  getJwtSecret,
  issueAuthCookies,
  clearAuthCookies,
  authenticate,
  requireRole,
  parsePositiveInt,
  parsePagination,
  sanitizeText,
} = require('./platform/security');

const router = express.Router();

const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: Number(process.env.ARGON2_MEMORY_COST || 65536),
  timeCost: Number(process.env.ARGON2_TIME_COST || 3),
  parallelism: Number(process.env.ARGON2_PARALLELISM || 4),
};

const VALID_ROLES = new Set(['user', 'moderator', 'admin']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function signSessionToken(user) {
  return jwt.sign(
    { userId: user.id, email: user.email, role: user.role || 'user' },
    getJwtSecret(),
    { expiresIn: '2h', algorithm: 'HS256' }
  );
}

async function verifyPassword(storedHash, plainPassword) {
  if (!storedHash) return { valid: false, needsRehash: false };
  if (storedHash.startsWith('$argon2id$')) {
    const valid = await argon2.verify(storedHash, plainPassword);
    return { valid, needsRehash: false };
  }
  // Seamless legacy bcrypt migration to Argon2id on successful login
  if (storedHash.startsWith('$2a$') || storedHash.startsWith('$2b$') || storedHash.startsWith('$2y$')) {
    const valid = await bcrypt.compare(plainPassword, storedHash);
    return { valid, needsRehash: valid };
  }
  return { valid: false, needsRehash: false };
}

// Register (always creates role='user' — prevents privilege escalation)
router.post('/register', authLimiter, idempotency('user-register'), async (req, res) => {
  const email = sanitizeText(req.body?.email, 255).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const name = sanitizeText(req.body?.name, 120) || null;

  if (!email || !EMAIL_RE.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters long' });
  }

  try {
    const passwordHash = await argon2.hash(password, ARGON2_OPTIONS);
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'user')
       RETURNING id, email, name, role, created_at`,
      [email, passwordHash, name]
    );
    const user = result.rows[0];
    const token = signSessionToken(user);
    const csrfToken = issueAuthCookies(res, token);

    logger.info('user_registered', { userId: user.id, algo: 'argon2id' });
    res.status(201).json({ ...user, token, csrfToken });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }
    logger.error('register_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login (Argon2id + transparent rehash from bcrypt + HttpOnly cookie + CSRF token)
router.post('/login', authLimiter, async (req, res) => {
  const email = sanitizeText(req.body?.email, 255).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const result = await pool.query(
      'SELECT id, email, name, role, wallet_address, password_hash, created_at FROM users WHERE email = $1',
      [email]
    );
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'Invalid email or password' });

    const { valid, needsRehash } = await verifyPassword(user.password_hash, password);
    if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

    if (needsRehash) {
      const upgradedHash = await argon2.hash(password, ARGON2_OPTIONS);
      await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [upgradedHash, user.id]);
      logger.info('password_rehashed_to_argon2id', { userId: user.id });
    }

    const token = signSessionToken(user);
    const csrfToken = issueAuthCookies(res, token);

    const safeUser = {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      wallet_address: user.wallet_address || null,
      created_at: user.created_at,
    };
    await cacheSet(`user:me:${user.id}`, safeUser, 60);

    res.json({ token, csrfToken, user: safeUser });
  } catch (err) {
    logger.error('login_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Logout — clears HttpOnly session & CSRF cookies
router.post('/logout', (req, res) => {
  clearAuthCookies(res);
  res.json({ ok: true });
});

// Get current user profile (protected + Redis cached)
router.get('/me', authenticate, async (req, res) => {
  const cacheKey = `user:me:${req.user.userId}`;
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const result = await pool.query(
      'SELECT id, email, name, role, wallet_address, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });

    await cacheSet(cacheKey, result.rows[0], 60);
    res.setHeader('X-Cache', 'MISS');
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('get_me_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update own profile (protected + cache invalidation)
router.patch('/me', authenticate, writeLimiter, async (req, res) => {
  const name = sanitizeText(req.body?.name, 120);
  if (!name) return res.status(400).json({ error: 'Name is required' });

  try {
    const result = await pool.query(
      `UPDATE users SET name = $1 WHERE id = $2
       RETURNING id, email, name, role, wallet_address, created_at`,
      [name, req.user.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });

    await cacheDel(`user:me:${req.user.userId}`);
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('update_me_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Link / update user's EVM wallet address for gasless EIP-712 signing & on-chain settlement
const WALLET_RE = /^0x[a-fA-F0-9]{40}$/;
router.patch('/wallet', authenticate, writeLimiter, async (req, res) => {
  const raw = typeof req.body?.walletAddress === 'string' ? req.body.walletAddress.trim() : '';
  const walletAddress = raw ? raw.toLowerCase() : null;
  if (walletAddress && !WALLET_RE.test(walletAddress)) {
    return res.status(400).json({ error: 'Invalid wallet address (expected 0x + 40 hex chars)' });
  }

  try {
    const result = await pool.query(
      `UPDATE users SET wallet_address = $1 WHERE id = $2
       RETURNING id, email, name, role, wallet_address, created_at`,
      [walletAddress, req.user.userId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });

    await cacheDel(`user:me:${req.user.userId}`);
    logger.info('wallet_linked', { userId: req.user.userId, hasWallet: Boolean(walletAddress) });
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('update_wallet_failed', { error: err.message, requestId: req.requestId });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Batch lookup public display info (eliminates N+1 calls from chat/listing UI)
router.post('/batch', authenticate, async (req, res) => {
  const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
  const ids = [...new Set(rawIds.map((v) => parsePositiveInt(v)).filter(Boolean))].slice(0, 50);
  if (ids.length === 0) return res.json({ users: [] });

  try {
    const result = await pool.query(
      'SELECT id, name, role, wallet_address FROM users WHERE id = ANY($1::int[])',
      [ids]
    );
    res.json({ users: result.rows });
  } catch (err) {
    logger.error('batch_users_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// RBAC Admin endpoints — paginated user list
router.get('/admin/users', authenticate, requireRole('admin', 'moderator'), async (req, res) => {
  const { page, limit, offset } = parsePagination(req.query, 20, 100);
  try {
    const [rowsRes, countRes] = await Promise.all([
      pool.query(
        `SELECT id, email, name, role, created_at
         FROM users
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
      pool.query('SELECT COUNT(*)::int AS total FROM users'),
    ]);
    const total = countRes.rows[0].total;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    res.json({
      users: rowsRes.rows,
      pagination: { page, limit, total, totalPages, hasNext: page < totalPages, hasPrev: page > 1 },
    });
  } catch (err) {
    logger.error('admin_list_users_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

// RBAC Admin endpoint — update user role
router.patch('/admin/users/:id/role', authenticate, requireRole('admin'), writeLimiter, async (req, res) => {
  const targetId = parsePositiveInt(req.params.id);
  const role = sanitizeText(req.body?.role, 20).toLowerCase();
  if (!targetId) return res.status(400).json({ error: 'Invalid user id' });
  if (!VALID_ROLES.has(role)) return res.status(400).json({ error: 'Role must be user, moderator, or admin' });

  try {
    const result = await pool.query(
      `UPDATE users SET role = $1 WHERE id = $2
       RETURNING id, email, name, role, created_at`,
      [role, targetId]
    );
    if (!result.rows[0]) return res.status(404).json({ error: 'User not found' });

    await cacheDel(`user:me:${targetId}`);
    logger.info('user_role_updated', { actorId: req.user.userId, targetId, role });
    res.json(result.rows[0]);
  } catch (err) {
    logger.error('admin_role_update_failed', { error: err.message });
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
