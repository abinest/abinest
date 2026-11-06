#!/usr/bin/env bash
# Per-boot services for abitrack. Run from the repository root with bash -l.
set -euo pipefail

if [[ ! -f package.json || ! -f pnpm-lock.yaml ]]; then
  echo "abitrack start must run from the repository root" >&2
  exit 1
fi

ROOT="$(pwd)"

start_postgres() {
  if pg_isready -q; then
    return 0
  fi
  sudo service postgresql start || true
  if pg_isready -q; then
    return 0
  fi
  local ver
  ver="$(ls /etc/postgresql 2>/dev/null | sort -V | tail -n 1 || true)"
  if [[ -n "${ver}" ]]; then
    sudo pg_ctlcluster "${ver}" main start || true
  fi
}

start_postgres
for _ in $(seq 1 30); do
  if pg_isready -q; then
    break
  fi
  sleep 1
done
pg_isready -q

sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'abitrack') THEN
    CREATE ROLE abitrack LOGIN PASSWORD 'abitrack' SUPERUSER;
  ELSE
    ALTER ROLE abitrack WITH LOGIN PASSWORD 'abitrack' SUPERUSER;
  END IF;
END
$$;
SQL

if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname = 'abitrack'" | grep -q 1; then
  sudo -u postgres createdb -O abitrack abitrack
fi

# Bootstrap admin is required while the user table is empty. Local-only values.
if [[ ! -f apps/api/.env ]] || ! grep -q '^ADMIN_EMAIL="admin@example.com"$' apps/api/.env; then
  cat > apps/api/.env <<'EOF'
NODE_ENV=development
PORT=3000
DATABASE_URL="postgresql://abitrack:abitrack@127.0.0.1:5432/abitrack?schema=public"
JWT_ACCESS_SECRET="local-dev-jwt-access-secret-32chars-min"
SESSION_TTL_DAYS="7"
SESSION_IDLE_HOURS="12"
ADMIN_EMAIL="admin@example.com"
ADMIN_PASSWORD="local-dev-admin-password"
CORS_ORIGINS="http://localhost:5173,http://127.0.0.1:5173"
STORAGE_ENABLED="false"
MAIL_ENABLED="false"
NOTIFICATION_ENABLED="false"
REALTIME_REDIS_ENABLED="false"
EOF
fi

if [[ ! -f apps/panel/.env ]]; then
  cp apps/panel/.env.example apps/panel/.env
fi

pnpm --filter @app/api db:deploy

# Nest watch stays alive after a boot crash. Restart a session that is not serving.
if tmux has-session -t abitrack-api 2>/dev/null; then
  if ! curl -sf -o /dev/null http://127.0.0.1:3000/api/v1/auth/csrf; then
    tmux kill-session -t abitrack-api
  fi
fi
if tmux has-session -t abitrack-panel 2>/dev/null; then
  if ! curl -sf -o /dev/null http://127.0.0.1:5173/; then
    tmux kill-session -t abitrack-panel
  fi
fi

if ! tmux has-session -t abitrack-api 2>/dev/null; then
  # `pnpm build` emits dist/src/main.js and leaves the Nest watcher unable to
  # resolve dist/main. A clean outDir lets `nest start --watch` compile again.
  rm -rf apps/api/dist
  tmux new-session -d -s abitrack-api -c "${ROOT}" "pnpm api:dev 2>&1 | tee /tmp/abitrack-api.log"
fi
if ! tmux has-session -t abitrack-panel 2>/dev/null; then
  tmux new-session -d -s abitrack-panel -c "${ROOT}" "pnpm panel:dev -- --host 0.0.0.0 --port 5173 2>&1 | tee /tmp/abitrack-panel.log"
fi

api_ok=0
panel_ok=0
for _ in $(seq 1 60); do
  if curl -sf -o /dev/null http://127.0.0.1:3000/api/v1/auth/csrf; then
    api_ok=1
  fi
  if curl -sf -o /dev/null http://127.0.0.1:5173/; then
    panel_ok=1
  fi
  if [[ "${api_ok}" == 1 && "${panel_ok}" == 1 ]]; then
    echo "abitrack api and panel are ready"
    exit 0
  fi
  sleep 2
done

echo "abitrack services did not become ready (api=${api_ok} panel=${panel_ok})" >&2
echo "--- api log ---" >&2
tail -n 80 /tmp/abitrack-api.log >&2 || true
echo "--- panel log ---" >&2
tail -n 80 /tmp/abitrack-panel.log >&2 || true
exit 1
