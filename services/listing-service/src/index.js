require('dotenv').config();
process.env.SERVICE_NAME = process.env.SERVICE_NAME || 'listing-service';

const { initTelemetry, shutdownTelemetry, tracingMiddleware } = require('./platform/telemetry');
initTelemetry(process.env.SERVICE_NAME);

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { init, ping, pool } = require('./db');
const routes = require('./routes');
const chainRoutes = require('./chainRoutes');
const { stripeBreaker } = require('./stripe');
const { s3Breaker } = require('./s3');
const { cloudinaryBreaker } = require('./cloudinary');
const { rpcBreaker, startChainIndexer, stopChainIndexer } = require('./blockchain');
const { aiBreaker, getAiStatus } = require('./listingAi');
const { closeQueue } = require('./queue');
const { logger, requestLogger } = require('./platform/logger');
const { metricsMiddleware, getSummary, toPrometheus } = require('./platform/metrics');
const { brotliCompression } = require('./platform/compression');
const { getRedis, isRedisReady, closeRedis, redisBreaker } = require('./platform/redis');
const { apiLimiter } = require('./platform/rateLimiter');
const { buildCorsOptions } = require('./platform/security');

const app = express();
const PORT = Number(process.env.PORT || 3002);

app.set('trust proxy', 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(buildCorsOptions()));
app.use(cookieParser());
app.use(tracingMiddleware);
app.use(metricsMiddleware);
app.use(requestLogger);
app.use(brotliCompression);
app.use(express.json({ limit: '1mb' }));

app.get('/health/live', (_req, res) => {
  res.json({ status: 'ok', service: 'listing-service', uptimeSec: Math.round(process.uptime()) });
});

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
    service: 'listing-service',
    checks: { postgres: dbOk, redis: redisOk },
    ai: getAiStatus(),
    circuitBreakers: [redisBreaker.getStatus(), stripeBreaker.getStatus(), cloudinaryBreaker.getStatus(), s3Breaker.getStatus(), rpcBreaker.getStatus(), aiBreaker.getStatus()],
  });
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', service: 'listing-service', redis: isRedisReady() });
});

app.get('/metrics', (_req, res) => {
  res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
  res.send(toPrometheus());
});
app.get('/metrics/json', (_req, res) => {
  res.json(getSummary());
});

app.use('/api/listings/chain', apiLimiter, chainRoutes);
app.use('/api/listings', apiLimiter, routes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, req, res, _next) => {
  logger.error('unhandled_error', {
    error: err.message,
    requestId: req.requestId,
    traceId: req.traceId,
  });
  const status = err.status || (err.code === 'LIMIT_FILE_SIZE' ? 413 : err.message?.includes('CORS') ? 403 : 500);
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
    startChainIndexer();
    server = app.listen(PORT, () => {
      logger.info('service_started', { port: PORT, nodeEnv: process.env.NODE_ENV || 'development' });
    });
    server.requestTimeout = Number(process.env.HTTP_REQUEST_TIMEOUT_MS || 20000);
    server.headersTimeout = Number(process.env.HTTP_HEADERS_TIMEOUT_MS || 21000);
    server.keepAliveTimeout = Number(process.env.HTTP_KEEPALIVE_TIMEOUT_MS || 65000);
  } catch (err) {
    logger.fatal('service_start_failed', { error: err.message });
    process.exit(1);
  }
}

async function shutdown(signal) {
  logger.info('service_shutting_down', { signal });
  stopChainIndexer();
  if (server) {
    server.close(async () => {
      await Promise.allSettled([pool.end(), closeQueue(), closeRedis(), shutdownTelemetry()]);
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
