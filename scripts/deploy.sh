#!/usr/bin/env bash
# Runs ON THE SERVER (called by GitHub Actions over SSH, or by hand).
# Safe update: DB backup -> checkout ref -> rebuild -> wait for /api/health.
# Usage: ./scripts/deploy.sh [ref]   ref = branch (default main), tag or commit SHA
# Never uses `down -v`: database and media volumes are untouched.
set -euo pipefail
cd "$(dirname "$0")/.."
REF="${1:-main}"
COMPOSE="docker compose --profile prod"

[ -f .env ] || { echo ".env not found in $(pwd)" >&2; exit 1; }

# Serialise deploys (a hand run during an Actions run would corrupt the build).
exec 9>.deploy.lock
flock -n 9 || { echo "another deploy is running" >&2; exit 1; }

echo "==> backup database"
./scripts/backup.sh

PREV="$(git rev-parse HEAD)"
echo "==> update code to '$REF' (currently $PREV)"
git fetch --tags --prune origin
if git ls-remote --exit-code --heads origin "$REF" >/dev/null 2>&1; then
  git checkout "$REF"
  # fails (instead of overwriting) if the server holds local edits that diverge
  git merge --ff-only "origin/$REF"
else
  git checkout --detach "$REF"        # tag or commit SHA: used for rollbacks
fi
NOW="$(git rev-parse --short HEAD)"

echo "==> rebuild and restart (migrations run when api starts)"
$COMPOSE up -d --build --remove-orphans

echo "==> wait for api health"
for i in $(seq 1 40); do
  if $COMPOSE exec -T api python -c "import urllib.request as u; u.urlopen('http://localhost:8000/api/health', timeout=3)" >/dev/null 2>&1; then
    echo "OK: $NOW is live"
    echo "$(date -u +%FT%TZ) $PREV -> $(git rev-parse HEAD) ($REF)" >> deploy.log
    docker image prune -f >/dev/null
    exit 0
  fi
  sleep 3
done

echo "FAILED: api did not become healthy. Logs:" >&2
$COMPOSE logs --tail=60 api >&2
echo "Roll back the code:  ./scripts/deploy.sh $PREV" >&2
echo "A pre-deploy database dump is in ./backups. Restore it ONLY if a migration damaged data (./scripts/restore.sh)." >&2
exit 1
