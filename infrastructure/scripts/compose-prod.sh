#!/usr/bin/env bash
# Runs the production stack outside Coolify (CI, a local check). Coolify reads
# `exclude_from_hc`, which plain Docker Compose refuses, so it is removed on the way.
#
#   infrastructure/scripts/compose-prod.sh --env-file prod.env [-f override.yml] up -d --build --wait
set -euo pipefail
cd "$(dirname "$0")/../.."
args=()
extra=()
while [[ $# -gt 0 ]]; do
  case "$1" in
    -f) extra+=(-f "$2"); shift 2 ;;
    *) args+=("$1"); shift ;;
  esac
done
sed '/exclude_from_hc/d' compose.production.yml |
  docker compose --project-directory . -p "${COMPOSE_PROJECT:-cartizen-prod}" -f - "${extra[@]}" "${args[@]}"
