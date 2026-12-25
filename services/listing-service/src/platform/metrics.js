const MAX_SAMPLES = 2000;
const BUCKETS = [10, 25, 50, 100, 200, 350, 500, 1000, 2500, 5000];

const state = {
  startedAt: Date.now(),
  totalRequests: 0,
  totalErrors: 0,
  cacheHits: 0,
  cacheMisses: 0,
  routes: new Map(), // routeKey -> { count, errors, sumMs, buckets, samples }
  circuitBreakers: new Map(), // name -> { state, failures, successes, openCount }
};

function normalizeRoute(req) {
  if (req.route?.path) {
    return `${req.baseUrl || ''}${req.route.path}`;
  }
  const clean = (req.originalUrl || req.url || '/').split('?')[0];
  return clean
    .replace(/\/[0-9a-f]{24}(?=\/|$)/gi, '/:id')
    .replace(/\/\d+(?=\/|$)/g, '/:id');
}

function getOrCreateRoute(key) {
  if (!state.routes.has(key)) {
    state.routes.set(key, {
      count: 0,
      errors: 0,
      sumMs: 0,
      buckets: BUCKETS.map(() => 0),
      samples: [],
    });
  }
  return state.routes.get(key);
}

function percentile(samples, p) {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

function recordCacheHit() { state.cacheHits += 1; }
function recordCacheMiss() { state.cacheMisses += 1; }

function recordCircuitBreaker(name, breakerState) {
  state.circuitBreakers.set(name, {
    ...breakerState,
    updatedAt: Date.now(),
  });
}

function metricsMiddleware(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const path = (req.originalUrl || req.url || '').split('?')[0];
    if (path === '/metrics' || path === '/metrics/json' || path === '/health/live') return;

    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    const key = `${req.method} ${normalizeRoute(req)}`;
    const r = getOrCreateRoute(key);

    state.totalRequests += 1;
    r.count += 1;
    r.sumMs += ms;
    if (res.statusCode >= 500) {
      state.totalErrors += 1;
      r.errors += 1;
    }

    for (let i = 0; i < BUCKETS.length; i += 1) {
      if (ms <= BUCKETS[i]) r.buckets[i] += 1;
    }

    r.samples.push(ms);
    if (r.samples.length > MAX_SAMPLES) {
      r.samples.shift();
    }
  });
  next();
}

function getSummary() {
  const allSamples = [];
  const routes = {};
  for (const [key, r] of state.routes.entries()) {
    allSamples.push(...r.samples);
    routes[key] = {
      count: r.count,
      errors: r.errors,
      avgMs: r.count ? Math.round((r.sumMs / r.count) * 100) / 100 : 0,
      p50Ms: percentile(r.samples, 50),
      p95Ms: percentile(r.samples, 95),
      p99Ms: percentile(r.samples, 99),
    };
  }
  const cacheTotal = state.cacheHits + state.cacheMisses;
  return {
    service: process.env.SERVICE_NAME || 'molbhaav-service',
    uptimeSec: Math.round((Date.now() - state.startedAt) / 1000),
    requests: {
      total: state.totalRequests,
      errors: state.totalErrors,
      errorRate: state.totalRequests ? Math.round((state.totalErrors / state.totalRequests) * 10000) / 10000 : 0,
    },
    latency: {
      p50Ms: percentile(allSamples, 50),
      p95Ms: percentile(allSamples, 95),
      p99Ms: percentile(allSamples, 99),
    },
    cache: {
      hits: state.cacheHits,
      misses: state.cacheMisses,
      hitRatio: cacheTotal ? Math.round((state.cacheHits / cacheTotal) * 10000) / 10000 : 0,
    },
    circuitBreakers: Object.fromEntries(state.circuitBreakers.entries()),
    routes,
  };
}

function toPrometheus() {
  const svc = process.env.SERVICE_NAME || 'molbhaav-service';
  const lines = [
    '# HELP http_requests_total Total HTTP requests processed',
    '# TYPE http_requests_total counter',
    `http_requests_total{service="${svc}"} ${state.totalRequests}`,
    '# HELP http_errors_total Total HTTP 5xx responses',
    '# TYPE http_errors_total counter',
    `http_errors_total{service="${svc}"} ${state.totalErrors}`,
    '# HELP cache_hits_total Total Redis cache hits',
    '# TYPE cache_hits_total counter',
    `cache_hits_total{service="${svc}"} ${state.cacheHits}`,
    '# HELP cache_misses_total Total Redis cache misses',
    '# TYPE cache_misses_total counter',
    `cache_misses_total{service="${svc}"} ${state.cacheMisses}`,
    '# HELP http_request_duration_ms HTTP request latency histogram in milliseconds',
    '# TYPE http_request_duration_ms histogram',
  ];

  for (const [key, r] of state.routes.entries()) {
    const spaceIdx = key.indexOf(' ');
    const method = key.slice(0, spaceIdx);
    const route = key.slice(spaceIdx + 1).replace(/"/g, '\\"');
    const labels = `service="${svc}",method="${method}",route="${route}"`;
    for (let i = 0; i < BUCKETS.length; i += 1) {
      lines.push(`http_request_duration_ms_bucket{${labels},le="${BUCKETS[i]}"} ${r.buckets[i]}`);
    }
    lines.push(`http_request_duration_ms_bucket{${labels},le="+Inf"} ${r.count}`);
    lines.push(`http_request_duration_ms_sum{${labels}} ${Math.round(r.sumMs * 100) / 100}`);
    lines.push(`http_request_duration_ms_count{${labels}} ${r.count}`);
  }

  lines.push('# HELP http_request_duration_p95_ms Rolling p95 latency in milliseconds');
  lines.push('# TYPE http_request_duration_p95_ms gauge');
  for (const [key, r] of state.routes.entries()) {
    const spaceIdx = key.indexOf(' ');
    const method = key.slice(0, spaceIdx);
    const route = key.slice(spaceIdx + 1).replace(/"/g, '\\"');
    lines.push(`http_request_duration_p95_ms{service="${svc}",method="${method}",route="${route}"} ${percentile(r.samples, 95)}`);
  }

  lines.push('# HELP circuit_breaker_state Circuit breaker state (0=closed, 1=half_open, 2=open)');
  lines.push('# TYPE circuit_breaker_state gauge');
  for (const [name, cb] of state.circuitBreakers.entries()) {
    const val = cb.state === 'OPEN' ? 2 : cb.state === 'HALF_OPEN' ? 1 : 0;
    lines.push(`circuit_breaker_state{service="${svc}",dependency="${name}"} ${val}`);
  }

  return `${lines.join('\n')}\n`;
}

module.exports = {
  metricsMiddleware,
  recordCacheHit,
  recordCacheMiss,
  recordCircuitBreaker,
  getSummary,
  toPrometheus,
};
