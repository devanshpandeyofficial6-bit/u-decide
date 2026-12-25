#!/bin/sh
set -eu

if [ $# -lt 2 ]; then
  echo "Usage: $0 <db_name: users_db|listings_db|chat_db> <backup_file.gz>"
  exit 1
fi

DB_NAME="$1"
BACKUP_FILE="$2"
POSTGRES_HOST="${POSTGRES_HOST:-postgres}"
POSTGRES_USER="${POSTGRES_USER:-postgres}"

if [ -f "${BACKUP_FILE}.sha256" ]; then
  echo "[restore] Verifying checksum..."
  sha256sum -c "${BACKUP_FILE}.sha256"
fi

if [ "$DB_NAME" = "chat_db" ]; then
  mongorestore --uri="${MONGO_URI:-mongodb://mongo:27017/chat_db}" --archive="$BACKUP_FILE" --gzip --drop
else
  gunzip -c "$BACKUP_FILE" | psql -h "$POSTGRES_HOST" -U "$POSTGRES_USER" -d "$DB_NAME"
fi

echo "[restore] Restored $DB_NAME from $BACKUP_FILE"
