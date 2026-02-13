#!/usr/bin/env bash
set -euo pipefail

# Generates a self-signed dev certificate for LAN + localhost usage.
# Output:
#   .devcert/dev.key
#   .devcert/dev.crt
#
# Notes:
# - Mobile browsers require HTTPS (secure context) for mic/camera permissions.
# - For iOS, you may need to install/trust this certificate.

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT_DIR="${ROOT_DIR}/.devcert"
KEY_PATH="${OUT_DIR}/dev.key"
CRT_PATH="${OUT_DIR}/dev.crt"

mkdir -p "${OUT_DIR}"

if command -v hostname >/dev/null 2>&1; then
  LAN_IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
else
  LAN_IP=""
fi

DEV_HOSTS="${DEV_CERT_HOSTS:-}"
if [[ -z "${DEV_HOSTS}" ]]; then
  # Default SAN set: localhost + primary LAN IP (if available)
  if [[ -n "${LAN_IP}" ]]; then
    DEV_HOSTS="localhost,127.0.0.1,${LAN_IP}"
  else
    DEV_HOSTS="localhost,127.0.0.1"
  fi
fi

IFS=',' read -r -a HOST_ARR <<< "${DEV_HOSTS}"

SAN=""
for h in "${HOST_ARR[@]}"; do
  h="$(echo "${h}" | xargs)"
  [[ -z "${h}" ]] && continue
  if [[ "${h}" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    SAN="${SAN}IP:${h},"
  else
    SAN="${SAN}DNS:${h},"
  fi
done
SAN="${SAN%,}"

echo "Generating dev cert with SAN: ${SAN}"

# Requires openssl >= 1.1.1 for -addext.
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout "${KEY_PATH}" \
  -out "${CRT_PATH}" \
  -days 365 \
  -subj "/CN=thevote-local-dev" \
  -addext "subjectAltName=${SAN}"

echo "Wrote:"
echo "  ${KEY_PATH}"
echo "  ${CRT_PATH}"

