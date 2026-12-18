#!/usr/bin/env bash
# Drops and recreates the local development database, then re-applies migrations.
# Local use only: refuses to run when NODE_ENV=production.
set -euo pipefail

if [[ "${NODE_ENV:-development}" == "production" ]]; then
  echo "Refusing to reset the database with NODE_ENV=production" >&2
  exit 1
fi

cd "$(dirname "$0")/../.."
docker compose down --volumes postgres
docker compose up -d --wait postgres
pnpm --filter @cartizen/database migrate:deploy
