#!/usr/bin/env bash
# Restores a dump made by scripts/backup.sh into the production PostgreSQL.
# DESTRUCTIVE: replaces the current database contents. A safety dump of the
# current state is taken first, and you must type the database name to confirm.
# Usage: ./scripts/restore.sh backups/inmotion_YYYYMMDD_HHMMSS.dump
set -euo pipefail
cd "$(dirname "$0")/.."
[ $# -eq 1 ] && [ -f "$1" ] || { echo "Usage: $0 <dump file>" >&2; exit 2; }
set -a; source .env; set +a
DB="${POSTGRES_DB:-inmotion}"; USER_="${POSTGRES_USER:-inmotion}"

read -r -p "This REPLACES database '$DB' with $1. Type the database name to continue: " answer
[ "$answer" = "$DB" ] || { echo "Aborted."; exit 1; }

echo "==> safety dump of the current state"
mkdir -p backups
docker compose exec -T db pg_dump -U "$USER_" -Fc "$DB" > "backups/before_restore_$(date +%Y%m%d_%H%M%S).dump"

echo "==> stopping writers (api, worker, bot)"
docker compose --profile prod stop api worker bot

echo "==> restoring"
docker compose exec -T db pg_restore -U "$USER_" -d "$DB" --clean --if-exists --no-owner < "$1"

echo "==> starting services (alembic upgrade head runs on api start)"
docker compose --profile prod up -d
echo "Done."
