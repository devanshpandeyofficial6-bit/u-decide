import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CircuitBreaker } = require('../services/user-service/src/platform/circuitBreaker.js');
const { brotliCompression } = require('../services/user-service/src/platform/compression.js');
const { metricsMiddleware, getSummary, toPrometheus } = require('../services/user-service/src/platform/metrics.js');
const { tracingMiddleware } = require('../services/user-service/src/platform/telemetry.js');
const { idempotency } = require('../services/user-service/src/platform/idempotency.js');
const {
  requireRole,
  parsePositiveInt,
  parseNonNegativeNumber,
  escapeLike,
  parsePagination,
} = require('../services/user-service/src/platform/security.js');

// ── 1. Circuit breaker transitions & timeouts ───────────────────────────
test('CircuitBreaker opens after threshold, fails fast, and recovers via HALF_OPEN', async () => {
  const cb = new CircuitBreaker('test-dep', { failureThreshold: 2, cooldownMs: 80, timeoutMs: 200 });
  assert.equal(cb.getStatus().state, 'CLOSED');

  await assert.rejects(() => cb.exec(async () => { throw new Error('boom1'); }));
  assert.equal(cb.getStatus().state, 'CLOSED');

  await assert.rejects(() => cb.exec(async () => { throw new Error('boom2'); }));
  assert.equal(cb.getStatus().state, 'OPEN');

  const fb = await cb.exec(async () => 'live', () => 'fallback');
  assert.equal(fb, 'fallback');

  await new Promise((r) => setTimeout(r, 95));
  assert.equal(cb.getStatus().state, 'HALF_OPEN');

  const recovered = await cb.exec(async () => 'ok');
  assert.equal(recovered, 'ok');
  assert.equal(cb.getStatus().state, 'CLOSED');
});

test('CircuitBreaker enforces timeoutMs', async () => {
  const cb = new CircuitBreaker('slow-dep', { failureThreshold: 3, timeoutMs: 40 });
  await assert.rejects(
    () => cb.exec(() => new Promise((r) => setTimeout(() => r('late'), 200))),
    /timed out/i
  );
});

// ── 2. SQL injection hardening & pagination validation helpers ───────────
test('Security input parsers reject SQLi payloads & clamp pagination', () => {
  assert.equal(parsePositiveInt('42'), 42);
  assert.equal(parsePositiveInt('1; DROP TABLE users;--'), null);
  assert.equal(parsePositiveInt('-5'), null);
  assert.equal(parsePositiveInt('0'), null);
  assert.equal(parseNonNegativeNumber('0'), 0);
  assert.equal(parseNonNegativeNumber('-10'), null);
  assert.equal(escapeLike('100%_test\\'), '100\\%\\_test\\\\');

  const pg = parsePagination({ page: '2', limit: '999' }, 12, 48);
  assert.equal(pg.page, 2);
  assert.equal(pg.limit, 48);
  assert.equal(pg.offset, 48);
});

// ── 3. RBAC middleware enforcement ───────────────────────────────────────
test('requireRole enforces RBAC properly', () => {
  const guard = requireRole('admin', 'moderator');
  const makeRes = () => {
    const out = { statusCode: 200, body: null };
    return {
      out,
      status(code) { out.statusCode = code; return this; },
      json(body) { out.body = body; return this; },
    };
  };

  // Missing auth -> 401
  let nextCalled = false;
  const r1 = makeRes();
  guard({}, r1, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(r1.out.statusCode, 401);

  // Regular user -> 403
  const r2 = makeRes();
  guard({ user: { userId: 1, role: 'user' } }, r2, () => { nextCalled = true; });
  assert.equal(nextCalled, false);
  assert.equal(r2.out.statusCode, 403);

  // Admin -> allowed
  const r3 = makeRes();
  guard({ user: { userId: 2, role: 'admin' } }, r3, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});

// ── 4. Brotli compression middleware ─────────────────────────────────────
test('brotliCompression compresses JSON responses larger than 1KB', async () => {
  const largePayload = { items: Array.from({ length: 60 }, (_, i) => ({ id: i, title: 'Mol-Bhaav listing item description text' })) };
  const rawSize = Buffer.byteLength(JSON.stringify(largePayload));

  const headers = {};
  const result = await new Promise((resolve) => {
    const req = { method: 'GET', headers: { 'accept-encoding': 'br, gzip' } };
    const res = {
      headersSent: false,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      getHeader(k) { return headers[k.toLowerCase()]; },
      send(buf) { resolve(buf); },
      json(body) { resolve(body); },
    };
    brotliCompression(req, res, () => {
      res.json(largePayload);
    });
  });

  assert.equal(headers['content-encoding'], 'br');
  assert.ok(Buffer.isBuffer(result));
  assert.ok(result.length < rawSize, `Expected compressed (${result.length}) < raw (${rawSize})`);
});

// ── 5. OpenTelemetry W3C traceparent propagation ─────────────────────────
test('tracingMiddleware propagates incoming W3C traceparent traceId', () => {
  const incomingTraceId = '4bf92f3577b34da6a3ce929d0e0e4736';
  const headers = {};
  const req = { headers: { traceparent: `00-${incomingTraceId}-00f067aa0ba902b7-01` } };
  const res = { setHeader(k, v) { headers[k.toLowerCase()] = v; } };

  let called = false;
  tracingMiddleware(req, res, () => { called = true; });
  assert.equal(called, true);
  assert.equal(req.traceId, incomingTraceId);
  assert.equal(headers['x-trace-id'], incomingTraceId);
  assert.ok(headers.traceparent.startsWith(`00-${incomingTraceId}-`));
});

// ── 6. Idempotency key replay & mismatch detection ───────────────────────
test('idempotency replays identical requests and rejects mismatched payloads', async () => {
  const mw = idempotency('test-scope');
  const key = `idem-test-${Date.now()}`;

  const invoke = (body) => new Promise((resolve) => {
    const headers = {};
    const out = { statusCode: 200, body: null, headers };
    const req = {
      method: 'POST',
      originalUrl: '/api/listings',
      ip: '127.0.0.1',
      user: { userId: 99 },
      headers: { 'idempotency-key': key },
      body,
    };
    const res = {
      statusCode: 200,
      setHeader(k, v) { headers[k.toLowerCase()] = v; },
      status(code) { this.statusCode = code; out.statusCode = code; return this; },
      json(data) { out.body = data; resolve(out); return this; },
    };
    mw(req, res, () => {
      res.status(201).json({ id: 777, title: body.title });
    });
  });

  const first = await invoke({ title: 'Camera' });
  assert.equal(first.statusCode, 201);
  assert.equal(first.body.id, 777);

  // Small yield for async write fallback
  await new Promise((r) => setTimeout(r, 15));

  const replay = await invoke({ title: 'Camera' });
  assert.equal(replay.statusCode, 201);
  assert.equal(replay.headers['x-idempotent-replay'], 'true');
  assert.equal(replay.body.id, 777);

  const mismatch = await invoke({ title: 'Different Item' });
  assert.equal(mismatch.statusCode, 422);
});

// ── 7. p95 latency metrics & Prometheus export ───────────────────────────
test('metricsMiddleware tracks rolling p95 latency and exports Prometheus text', () => {
  const listeners = [];
  const req = { method: 'GET', originalUrl: '/api/listings?page=1', baseUrl: '/api/listings', route: { path: '/' } };
  const res = {
    statusCode: 200,
    on(event, fn) { if (event === 'finish') listeners.push(fn); },
  };
  metricsMiddleware(req, res, () => {});
  listeners.forEach((fn) => fn());

  const summary = getSummary();
  assert.ok(summary.requests.total >= 1);
  assert.ok(typeof summary.latency.p95Ms === 'number');

  const prom = toPrometheus();
  assert.match(prom, /http_request_duration_p95_ms/);
  assert.match(prom, /http_request_duration_ms_bucket/);
  assert.match(prom, /circuit_breaker_state/);
});

// ── 8. Secret hygiene: zero private API keys in frontend source ──────────
test('frontend source contains no server-side secret names', () => {
  const forbidden = ['STRIPE_SECRET_KEY', 'AWS_SECRET_ACCESS_KEY', 'AWS_ACCESS_KEY_ID', 'JWT_SECRET', 'sk_live_', 'sk_test_'];
  const srcDir = path.resolve('frontend/src');
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    return e.isDirectory() ? walk(full) : [full];
  });

  for (const file of walk(srcDir)) {
    if (!/\.(js|jsx|ts|tsx|css|html)$/.test(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    for (const token of forbidden) {
      assert.equal(content.includes(token), false, `Found forbidden secret token "${token}" in ${file}`);
    }
  }
});

// ── 9. Optional live E2E smoke tests (run with LIVE_BASE_URL=http://localhost:8080) ──
const liveUrl = process.env.LIVE_BASE_URL;
test('live stack health, pagination, and metrics endpoints', { skip: !liveUrl }, async () => {
  const gw = await fetch(`${liveUrl}/gateway/health`);
  assert.equal(gw.status, 200);

  const list = await fetch(`${liveUrl}/api/listings?page=1&limit=5`);
  assert.equal(list.status, 200);
  const body = await list.json();
  assert.ok(Array.isArray(body.listings));
  assert.ok(body.pagination && typeof body.pagination.totalPages === 'number');

  const metrics = await fetch(`${liveUrl}/metrics/listings`);
  assert.equal(metrics.status, 200);
  const text = await metrics.text();
  assert.match(text, /http_request_duration_p95_ms/);
});
