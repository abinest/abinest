#!/bin/sh
set -eu

# Browser-facing API base (same-origin path when nginx proxies /api → api service).
API_BASE_URL="${API_BASE_URL:-/api/v1}"
APP_ENV="${APP_ENV:-production}"
# Docker/Swarm upstream for the Nest API (service name on the overlay network).
API_PROXY_TARGET="${API_PROXY_TARGET:-http://api:3000}"

ENV_JS="${ENV_JS_PATH:-/usr/share/nginx/html/env.js}"
NGINX_TEMPLATE="${NGINX_TEMPLATE_PATH:-/etc/nginx/templates/default.conf.template}"
NGINX_CONF="${NGINX_CONF_PATH:-/etc/nginx/conf.d/default.conf}"

# Only substitute our vars — leave nginx `$host` / `$uri` etc. untouched.
export API_PROXY_TARGET
envsubst '${API_PROXY_TARGET}' < "$NGINX_TEMPLATE" > "$NGINX_CONF"

ENV_JSON="$(
  jq -n \
    --arg API_BASE_URL "$API_BASE_URL" \
    --arg APP_ENV "$APP_ENV" \
    '{API_BASE_URL: $API_BASE_URL, APP_ENV: $APP_ENV}'
)"

printf 'window.__ENV__ = %s;\n' "$ENV_JSON" > "$ENV_JS"

echo "entrypoint: proxy /api → ${API_PROXY_TARGET}; API_BASE_URL=${API_BASE_URL}; APP_ENV=${APP_ENV}"

exec "$@"
