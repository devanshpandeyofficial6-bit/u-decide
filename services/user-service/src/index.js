require('dotenv').config();
process.env.SERVICE_NAME = process.env.SERVICE_NAME || 'user-service';

const { initTelemetry, shutdownTelemetry, tracingMiddleware } = require('./platform/telemetry');
initTelemetry(process.env.SERVICE_NAME);

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { init, ping, pool } = require('./db');
const routes = require('./routes');
const { logger, requestLogger } = require('./platform/logger');
const { metricsMiddleware, getSummary, toPrometheus } = require('./platform/metrics');
const { brotliCompression } = require('./platform/compression');
const { getRedis, isRedisReady, closeRedis, redisBreaker } = require('./platform/redis');
const { apiLimiter } = require('./platform/rateLimiter');
const { buildCorsOptions } = require('./platform/security');

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(buildCorsOptions()));
app.use(cookieParser());
app.use(tracingMiddleware);
app.use(metricsMiddleware);
app.use(requestLogger);
app.use(brotliCompression);
app.use(express.json({ limit: '1mb' }));

// Liveness probe (fast, no external deps)
app.get('/health/live', (_req, res) => {
  res.json({ status: 'ok', service: 'user-service', uptimeSec: Math.round(process.uptime()) });
});

// Readiness probe (checks Postgres + Redis + circuit breakers)
app.get('/health/ready', async (_req, res) => {
  let dbOk = false;
  try {
    dbOk = await ping();
  } catch (err) {
    logger.warn('readiness_db_failed', { error: err.message });
  }
  const redisOk = isRedisReady();
  const status = dbOk ? 200 : 503;
  res.status(status).json({
    status: dbOk ? 'ready' : 'degraded',
    service: 'user-service',
    checks: { postgres: dbOk, redis: redisOk },
    circuitBreakers: [redisBreaker.getStatus()],
  });
});

// Backwards-compatible health endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'user-service', redis: isRedisReady() });
});

// Prometheus metrics + p95 JSON summary
app.get('/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(toPrometheus());
});
app.get('/metrics/json', (_req, res) => {
  res.json(getSummary());
});

app.use('/api/users', apiLimiter, routes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler (never leaks stack traces in production)
app.use((err, req, res, _next) => {
  logger.error('unhandled_error', {
    error: err.message,
    requestId: req.requestId,
    traceId: req.traceId,
  });
  const status = err.status || (err.message?.includes('CORS') ? 403 : 500);
  res.status(status).json({
    error: process.env.NODE_ENV === 'production' && status >= 500 ? 'Internal server error' : err.message,
    requestId: req.requestId,
  });
});

let server;

async function start() {
  try {
    getRedis();
    await init();
    server = app.listen(PORT, () => {
      logger.info('service_started', { port: PORT, nodeEnv: process.env.NODE_ENV || 'development' });
    });
    // HTTP server timeouts
    server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 15000);
    server.headersTimeout = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 16000);
    server.keepAliveTimeout = Number(process.env.HTTP_KEEPALIVE_TIMEOUT_MS || 65000);
  } catch (err) {
    logger.fatal('service_start_failed', { error: err.message });
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info('service_shutting_down', { signal });
  if (server) {
    server.close(async () => {
      await Promise.allSettled([pool.end(), closeRedis(), shutdownTelemetry()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  } else {
    process.exit(0);
  }
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
