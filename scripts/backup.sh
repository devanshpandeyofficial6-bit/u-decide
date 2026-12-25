#!/bin/sh
set -eu

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="${BACKUP_DIR:-/backups}"
POSTGRES_HOST="${POSTGRES_HOST:-postgres}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

mkdir -p "$BACKUP_DIR"

echo "[backup] Starting PostgreSQL backups at $TIMESTAMP..."
for DB in users_db listings_db; do
  OUT="${BACKUP_DIR}/${DB}_${TIMESTAMP}.sql.gz"
  pg_dump -h "$POSTGRES_HOST" -U "$POSTGRES_USER" --clean --if-exists "$DB" | gzip -9 > "$OUT"
  sha256sum "$OUT" > "${OUT}.sha256"
  echo "[backup] Saved $OUT"
done

if command -v mongodump >/dev/null 2>&1 && [ -n "${MONGO_URI:-}" ]; then
  MONGO_OUT="${BACKUP_DIR}/chat_db_${TIMESTAMP}.archive.gz"
  mongodump --uri="$MONGO_URI" --archive="$MONGO_OUT" --gzip
  sha256sum "$MONGO_OUT" > "${MONGO_OUT}.sha256"
  echo "[backup] Saved $MONGO_OUT"
fi

echo "[backup] Pruning backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -type f \( -name "*.gz" -o -name "*.sha256" \) -mtime "+${RETENTION_DAYS}" -delete
echo "[backup] Completed successfully at $(date -u +%Y%m%dT%H%M%SZ)"
