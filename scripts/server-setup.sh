#!/usr/bin/env bash
# One-time helper, run ON THE SERVER inside the cloned repo, as the deploy user.
# Checks prerequisites and installs the nightly backup cron. Idempotent; changes
# nothing outside the current user's crontab.
set -euo pipefail
cd "$(dirname "$0")/.."
ok=1
need() { command -v "$1" >/dev/null 2>&1 || { echo "MISSING: $1 ($2)"; ok=0; }; }
need docker "install Docker Engine + compose plugin"
need git "apt install git"
need flock "apt install util-linux"
docker compose version >/dev/null 2>&1 || { echo "MISSING: docker compose plugin"; ok=0; }
docker info >/dev/null 2>&1 || { echo "Cannot talk to Docker: add this user to the docker group (sudo usermod -aG docker \$USER) and log in again"; ok=0; }
[ -f .env ] || { echo "MISSING: .env (cp .env.example .env and fill it; see docs/DEPLOY.md section 2)"; ok=0; }
systemctl is-enabled docker >/dev/null 2>&1 || echo "NOTE: run 'sudo systemctl enable docker' so containers (incl. the Telegram bot) come back after a reboot"
[ "$ok" = 1 ] || { echo "Fix the items above and run again."; exit 1; }

line="0 2 * * * cd $(pwd) && ./scripts/backup.sh >> backups/backup.log 2>&1"
mkdir -p backups
if crontab -l 2>/dev/null | grep -qF "scripts/backup.sh"; then
  echo "backup cron already present"
else
  (crontab -l 2>/dev/null; echo "$line") | crontab -
  echo "installed backup cron: $line"
fi
echo "Server is ready. First start: docker compose --profile prod up -d --build"
