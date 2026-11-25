#!/bin/sh
set -eu

# Supports skip_migration=true and SKIP_MIGRATION=true.
skip="$(printf '%s' "${skip_migration:-${SKIP_MIGRATION:-false}}" | tr '[:upper:]' '[:lower:]')"

if [ "$skip" = "true" ] || [ "$skip" = "1" ]; then
  echo "entrypoint: skipping Prisma migrations (skip_migration=${skip})"
else
  echo "entrypoint: running Prisma migrations..."
  prisma migrate deploy
  echo "entrypoint: migrations complete"
fi

exec "$@"
