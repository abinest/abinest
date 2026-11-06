#!/usr/bin/env bash
# Idempotent Cloud Agent install for abitrack. Runs from the repository root.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
export CI=1

CLOUD_AGENT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=cloud-agent-lib.sh
source "${CLOUD_AGENT_DIR}/cloud-agent-lib.sh"

require_repo_root
require_node

sudo apt-get update
sudo apt-get install -y --no-install-recommends \
  postgresql \
  postgresql-contrib \
  ca-certificates \
  curl \
  tmux \
  build-essential \
  python3

wait_postgres
ensure_postgres_role_and_db
ensure_app_env

corepack enable
corepack prepare pnpm@10.32.1 --activate
if [[ -x "${HOME}/.local/share/pnpm/pnpm" ]]; then
  link_into_usr_local "${HOME}/.local/share/pnpm/pnpm" pnpm
fi
link_into_usr_local "$(command -v pnpm)" pnpm
hash -r

pnpm install --frozen-lockfile
# API resolves @app/contracts and @app/logger from dist/, which is gitignored.
pnpm exec turbo run build --filter=@app/contracts --filter=@app/logger --ui=stream
pnpm --filter @app/api db:generate

# Skills call `openspec`; pin to the version that generated .cursor/skills/openspec-*.
npm install -g "@fission-ai/openspec@1.13.1"
link_into_usr_local "$(command -v openspec)" openspec
hash -r
openspec --version
