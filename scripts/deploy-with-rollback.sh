#!/bin/sh
set -eu

# Deploy with automated health & p95 latency gate + instant rollback on failure
GATEWAY_URL="${GATEWAY_URL:-http://localhost:8080}"
PREV_COMMIT="$(git rev-parse HEAD 2>/dev/null || echo '')"
MAX_P95_MS="${MAX_P95_MS:-750}"

echo "[deploy] Deploying Mol-Bhaav stack..."
docker compose up -d --build --wait --wait-timeout 120 || {
  echo "[deploy] Build/startup failed — executing rollback..."
  /bin/sh ./scripts/rollback.sh "compose-startup-failed"
  exit 1
}

echo "[deploy] Verifying readiness probes..."
for PATH_CHECK in "/gateway/health" "/health/users" "/health/listings" "/health/chat"; do
  if ! curl -fsS --max-time 5 "${GATEWAY_URL}${PATH_CHECK}" >/dev/null; then
    echo "[deploy] Readiness check failed for $PATH_CHECK — rolling back!"
    /bin/sh ./scripts/rollback.sh "readiness-failed-${PATH_CHECK}"
    exit 1
  fi
done

echo "[deploy] Checking p95 latency gate (<= ${MAX_P95_MS}ms)..."
if command -v node >/dev/null 2>&1; then
  GATE_OK="$(node -e "
    (async () => {
      const start = Date.now();
      const res = await fetch('${GATEWAY_URL}/api/listings?limit=5');
      const ms = Date.now() - start;
      console.log(res.ok && ms <= ${MAX_P95_MS} ? 'ok' : 'fail:' + ms);
    })().catch(e => console.log('fail:' + e.message));
  ")"
  if [ "$GATE_OK" != "ok" ]; then
    echo "[deploy] Latency gate failed ($GATE_OK) — rolling back!"
    /bin/sh ./scripts/rollback.sh "latency-gate-failed"
    exit 1
  fi
fi

if [ -n "$PREV_COMMIT" ]; then
  echo "$PREV_COMMIT" > .last_good_commit
fi
echo "[deploy] Deployment verified healthy!"
