#!/usr/bin/env bash
# Idempotent Cloud Agent install for abitrack. Runs from the repository root.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# Caller must invoke this from the repository root (Cloud Agent install cwd).
if [[ ! -f package.json || ! -f pnpm-lock.yaml ]]; then
  echo "abitrack install must run from the repository root" >&2
  exit 1
fi

sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  postgresql \
  postgresql-contrib \
  ca-certificates \
  curl \
  tmux

# Ubuntu's package starts a cluster when a service manager is present.
# Fall back to pg_ctlcluster when `service` cannot launch it.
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

# Local-only credentials. Feature flags stay off, so Redis, S3, and SMTP are unused.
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

corepack enable
corepack prepare pnpm@10.32.1 --activate
# Login shells must find pnpm without rc-file PATH edits.
if [[ -x "${HOME}/.local/share/pnpm/pnpm" ]]; then
  sudo ln -sfn "${HOME}/.local/share/pnpm/pnpm" /usr/local/bin/pnpm
fi
PNPM_BIN="$(command -v pnpm)"
if [[ -n "${PNPM_BIN}" && "${PNPM_BIN}" != /usr/local/bin/pnpm ]]; then
  sudo ln -sfn "${PNPM_BIN}" /usr/local/bin/pnpm
fi
hash -r
pnpm install --frozen-lockfile
# API resolves @app/contracts and @app/logger from dist/, which is gitignored.
pnpm exec turbo run build --filter=@app/contracts --filter=@app/logger
pnpm --filter @app/api db:generate
