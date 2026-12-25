const crypto = require('crypto');
const { logger } = require('./logger');

let sdk = null;
let traceApi = null;

function initTelemetry(serviceName) {
  try {
    traceApi = require('@opentelemetry/api');
  } catch {
    traceApi = null;
  }

  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) {
    logger.info('otel_local_mode', {
      service: serviceName,
      note: 'Set OTEL_EXPORTER_OTLP_ENDPOINT to export spans to Jaeger/Tempo/Grafana.',
    });
    return;
  }

  try {
    const { NodeSDK } = require('@opentelemetry/sdk-node');
    const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');
    const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');

    const exporter = new OTLPTraceExporter({
      url: endpoint.endsWith('/v1/traces') ? endpoint : `${endpoint.replace(/\/$/, '')}/v1/traces`,
      timeoutMillis: 5000,
    });

    sdk = new NodeSDK({
      serviceName,
      traceExporter: exporter,
      instrumentations: [
        getNodeAutoInstrumentations({
          '@opentelemetry/instrumentation-fs': { enabled: false },
        }),
      ],
    });
    sdk.start();
    logger.info('otel_initialized', { service: serviceName, endpoint });
  } catch (err) {
    logger.warn('otel_init_failed', { service: serviceName, error: err.message });
  }
}

async function shutdownTelemetry() {
  if (sdk) {
    try {
      await sdk.shutdown();
    } catch (err) {
      logger.warn('otel_shutdown_error', { error: err.message });
    }
  }
}

function parseTraceparent(header) {
  if (typeof header !== 'string') return null;
  const parts = header.trim().split('-');
  if (parts.length !== 4) return null;
  const [version, traceId, spanId] = parts;
  if (version.length !== 2 || traceId.length !== 32 || spanId.length !== 16) return null;
  return { traceId, parentSpanId: spanId };
}

function tracingMiddleware(req, res, next) {
  const activeSpan = traceApi?.trace?.getActiveSpan?.();
  if (activeSpan) {
    const ctx = activeSpan.spanContext();
    req.traceId = ctx.traceId;
    req.spanId = ctx.spanId;
    res.setHeader('X-Trace-Id', ctx.traceId);
    res.setHeader('traceparent', `00-${ctx.traceId}-${ctx.spanId}-01`);
    return next();
  }

  const parsed = parseTraceparent(req.headers.traceparent);
  req.traceId = parsed?.traceId || crypto.randomBytes(16).toString('hex');
  req.spanId = crypto.randomBytes(8).toString('hex');
  res.setHeader('X-Trace-Id', req.traceId);
  res.setHeader('traceparent', `00-${req.traceId}-${req.spanId}-01`);
  next();
}

module.exports = { initTelemetry, shutdownTelemetry, tracingMiddleware };
