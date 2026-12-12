"""Takes a consistent backup of the configured database into ./backups/.

    python -m scripts.backup_db          # keeps the 14 newest backups

SQLite: uses the online backup API, so it is safe while the API is running.
PostgreSQL: runs `pg_dump -Fc` (needs the postgresql-client package; inside
Docker use `docker compose exec db pg_dump ...` instead, see the README).
Restore a PostgreSQL dump with `pg_restore --clean --if-exists -d <url> file`.
"""

import shutil
import sqlite3
import subprocess
import sys
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit

from app.core.config import get_settings

KEEP = 14
BACKUP_DIR = Path("backups")


def main() -> int:
    url = get_settings().database_url
    BACKUP_DIR.mkdir(exist_ok=True)
    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")

    if url.startswith("sqlite"):
        path = Path(urlsplit(url.replace("sqlite+aiosqlite", "sqlite")).path.lstrip("/") or "inmotion.db")
        out = BACKUP_DIR / f"inmotion-{stamp}.sqlite3"
        src, dst = sqlite3.connect(path), sqlite3.connect(out)
        with dst:
            src.backup(dst)
        src.close()
        dst.close()
    else:
        if shutil.which("pg_dump") is None:
            print("pg_dump topilmadi (postgresql-client o'rnating).")
            return 1
        out = BACKUP_DIR / f"inmotion-{stamp}.dump"
        pg_url = url.replace("postgresql+asyncpg://", "postgresql://")
        subprocess.run(["pg_dump", "-Fc", "-f", str(out), pg_url], check=True)

    print(f"Zaxira: {out} ({out.stat().st_size // 1024} KB)")

    old = sorted(BACKUP_DIR.glob("inmotion-*"))[:-KEEP]
    for f in old:
        f.unlink()
    return 0


if __name__ == "__main__":
    sys.exit(main())
