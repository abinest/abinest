#!/usr/bin/env bash
# Per-boot services for abitrack. Runs from the repository root.
set -euo pipefail
export CI=1

CLOUD_AGENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=cloud-agent-lib.sh
source "${CLOUD_AGENT_DIR}/cloud-agent-lib.sh"

require_repo_root
require_node

ROOT="$(pwd)"

wait_postgres
ensure_postgres_role_and_db
ensure_app_env

# Branch checkouts can change Prisma schema without rerunning install.
pnpm --filter @app/api db:generate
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
  # Bypass root turbo (`ui: tui`) so detached tmux is not stuck in the TUI.
  tmux new-session -d -s abitrack-api -c "${ROOT}" \
    "pnpm --filter @app/api dev 2>&1 | tee /tmp/abitrack-api.log"
fi
if ! tmux has-session -t abitrack-panel 2>/dev/null; then
  tmux new-session -d -s abitrack-panel -c "${ROOT}" \
    "pnpm --filter @app/panel dev -- --host 0.0.0.0 --port 5173 2>&1 | tee /tmp/abitrack-panel.log"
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
