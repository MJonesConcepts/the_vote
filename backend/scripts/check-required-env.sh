#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="${1:-backend/.env}"
MODE="${2:-production}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: env file not found: $ENV_FILE" >&2
  exit 1
fi

get_var() {
  local key="$1"
  local value
  value="$(grep -E "^${key}=" "$ENV_FILE" | tail -n1 | cut -d'=' -f2- || true)"
  value="${value%\"}"
  value="${value#\"}"
  printf '%s' "$value"
}

is_placeholder() {
  local v="$1"
  [[ -z "$v" ]] && return 0
  [[ "$v" == "your-super-secret-jwt-key" ]] && return 0
  [[ "$v" == "your-super-secret-refresh-key" ]] && return 0
  return 1
}

require_var() {
  local key="$1"
  local value
  value="$(get_var "$key")"
  if is_placeholder "$value"; then
    echo "MISSING: $key"
    return 1
  fi
  echo "OK: $key"
  return 0
}

status=0

echo "Checking env file: $ENV_FILE"
echo "Mode: $MODE"

declare -a required=(
  "DATABASE_URL"
  "JWT_SECRET"
  "JWT_REFRESH_SECRET"
  "FRONTEND_URL"
  "ALLOWED_ORIGINS"
  "MATRIX_BASE_URL"
  "MATRIX_RTC_URL"
  "MATRIX_OPENID_BASE_URL"
  "MATRIX_USER_SECRET"
  "MATRIX_RTC_AUTH_MODE"
  "LIVEKIT_KEY"
  "LIVEKIT_SECRET"
)

for key in "${required[@]}"; do
  if ! require_var "$key"; then
    status=1
  fi
done

node_env="$(get_var "NODE_ENV")"
if [[ "$MODE" == "production" && "$node_env" != "production" ]]; then
  echo "MISMATCH: NODE_ENV is '$node_env' (expected production)"
  status=1
else
  echo "OK: NODE_ENV=$node_env"
fi

if [[ $status -ne 0 ]]; then
  echo "\nEnv check failed. Fix missing vars before deploy."
  exit 1
fi

echo "\nEnv check passed."
