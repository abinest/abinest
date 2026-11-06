# Shared helpers for Cloud Agent install/start. Source from the repo root; do not execute.
# shellcheck shell=bash

require_repo_root() {
  if [[ ! -f package.json || ! -f pnpm-lock.yaml ]]; then
    echo "abitrack Cloud Agent scripts must run from the repository root" >&2
    exit 1
  fi
}

require_node() {
  local raw major minor
  raw="$(node -v 2>/dev/null || true)"
  raw="${raw#v}"
  if [[ -z "${raw}" ]]; then
    echo "Node.js >=22.19 is required but node was not found" >&2
    exit 1
  fi
  IFS=. read -r major minor _ <<<"${raw}"
  if ((major < 22 || (major == 22 && minor < 19))); then
    echo "Node.js >=22.19 is required (found v${raw})" >&2
    exit 1
  fi
}

postgres_ready() {
  sudo -u postgres pg_isready -q
}

# Ubuntu's package starts a cluster when a service manager is present.
# Fall back to pg_ctlcluster when `service` cannot launch it.
start_postgres() {
  if postgres_ready; then
    return 0
  fi
  sudo service postgresql start || true
  if postgres_ready; then
    return 0
  fi
  local ver
  ver="$(ls /etc/postgresql 2>/dev/null | sort -V | tail -n 1 || true)"
  if [[ -n "${ver}" ]]; then
    sudo pg_ctlcluster "${ver}" main start || true
  fi
}

wait_for_postgres() {
  local _
  for _ in $(seq 1 30); do
    if postgres_ready; then
      return 0
    fi
    sleep 1
  done
  postgres_ready
}

ensure_postgres_role_and_db() {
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
}

# Local-only credentials. Feature flags stay off, so Redis, S3, and SMTP are unused.
# Bootstrap admin is required while the user table is empty.
ensure_env_files() {
  if [[ ! -f apps/api/.env ]] || ! grep -q '^ADMIN_EMAIL="admin@example.com"$' apps/api/.env; then
    cat >apps/api/.env <<'EOF'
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
}

# Login shells must find shims without rc-file PATH edits.
link_bin() {
  local src="$1"
  local name="$2"
  if [[ -n "${src}" && -x "${src}" && "${src}" != "/usr/local/bin/${name}" ]]; then
    sudo ln -sfn "${src}" "/usr/local/bin/${name}"
  fi
}
