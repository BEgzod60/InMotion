#!/usr/bin/env bash
# Dumps the production PostgreSQL database into ./backups (keeps the last 14).
# Usage: ./scripts/backup.sh   (cron: 0 2 * * * cd /path/to/InMotion && ./scripts/backup.sh)
set -euo pipefail
cd "$(dirname "$0")/.."
set -a; source .env; set +a
mkdir -p backups
out="backups/inmotion_$(date +%Y%m%d_%H%M%S).dump"
docker compose exec -T db pg_dump -U "${POSTGRES_USER:-inmotion}" -Fc "${POSTGRES_DB:-inmotion}" > "$out"
echo "saved $out"
ls -1t backups/inmotion_*.dump | tail -n +15 | xargs -r rm --
