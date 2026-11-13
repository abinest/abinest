#!/usr/bin/env bash
# Per-boot services for abinest. Runs from the repository root.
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
pnpm --filter @abinest/api db:generate
pnpm --filter @abinest/api db:deploy

# Nest watch stays alive after a boot crash. Restart a session that is not serving.
if tmux has-session -t abinest-api 2>/dev/null; then
  if ! curl -sf -o /dev/null http://127.0.0.1:3000/api/v1/auth/csrf; then
    tmux kill-session -t abinest-api
  fi
fi
if tmux has-session -t abinest-panel 2>/dev/null; then
  if ! curl -sf -o /dev/null http://127.0.0.1:5173/; then
    tmux kill-session -t abinest-panel
  fi
fi

if ! tmux has-session -t abinest-api 2>/dev/null; then
  # `pnpm build` emits dist/src/main.js and leaves the Nest watcher unable to
  # resolve dist/main. A clean outDir lets `nest start --watch` compile again.
  rm -rf apps/api/dist
  # Bypass root turbo (`ui: tui`) so detached tmux is not stuck in the TUI.
  tmux new-session -d -s abinest-api -c "${ROOT}" \
    "pnpm --filter @abinest/api dev 2>&1 | tee /tmp/abinest-api.log"
fi
if ! tmux has-session -t abinest-panel 2>/dev/null; then
  tmux new-session -d -s abinest-panel -c "${ROOT}" \
    "pnpm --filter @abinest/panel dev -- --host 0.0.0.0 --port 5173 2>&1 | tee /tmp/abinest-panel.log"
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
    echo "abinest api and panel are ready"
    exit 0
  fi
  sleep 2
done

echo "abinest services did not become ready (api=${api_ok} panel=${panel_ok})" >&2
echo "--- api log ---" >&2
tail -n 80 /tmp/abinest-api.log >&2 || true
echo "--- panel log ---" >&2
tail -n 80 /tmp/abinest-panel.log >&2 || true
exit 1
