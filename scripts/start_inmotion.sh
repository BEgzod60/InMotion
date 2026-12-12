#!/usr/bin/env bash
set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Starting InMotion Backend on port 8002..."
cd "$DIR/backend"
if [ -d ".venv" ]; then
    source .venv/bin/activate
elif [ -d "venv" ]; then
    source venv/bin/activate
fi

nohup python -m uvicorn app.main:app --host 127.0.0.1 --port 8002 > "$DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "Backend started (PID: $BACKEND_PID)"

echo "Starting InMotion Frontend on port 3001..."
cd "$DIR/frontend"
# Next.js 16 needs Node >= 20.9; use the local copy when the system Node is older.
if [ -x "$HOME/.local/node20/bin/node" ]; then
    export PATH="$HOME/.local/node20/bin:$PATH"
fi
nohup npm run dev -- -p 3001 > "$DIR/frontend.log" 2>&1 &
FRONTEND_PID=$!
echo "Frontend started (PID: $FRONTEND_PID)"

echo "InMotion successfully started in background!"
echo "Backend logs: $DIR/backend.log"
echo "Frontend logs: $DIR/frontend.log"
