#!/bin/sh
set -eu

# Automated rollback helper for Kubernetes or Docker Compose deployments
NAMESPACE="${K8S_NAMESPACE:-default}"
REASON="${1:-healthcheck-failed}"

echo "[rollback] Triggered due to: $REASON"

if command -v kubectl >/dev/null 2>&1 && kubectl cluster-info >/dev/null 2>&1; then
  for DEPLOY in user-service listing-service chat-service frontend; do
    echo "[rollback] Rolling back deployment/$DEPLOY in namespace $NAMESPACE..."
    kubectl rollout undo "deployment/${DEPLOY}" -n "$NAMESPACE" || true
    kubectl rollout status "deployment/${DEPLOY}" -n "$NAMESPACE" --timeout=120s || true
  done
  echo "[rollback] Kubernetes rollback finished."
  exit 0
fi

if [ -f ".last_good_commit" ]; then
  TARGET="$(cat .last_good_commit)"
  echo "[rollback] Reverting Docker Compose stack to commit $TARGET..."
  git checkout "$TARGET"
  docker compose up -d --build
  echo "[rollback] Docker Compose rollback finished."
else
  echo "[rollback] No .last_good_commit found and kubectl unavailable."
  exit 1
fi
