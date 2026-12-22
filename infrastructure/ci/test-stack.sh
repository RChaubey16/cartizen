#!/usr/bin/env bash
# Builds the production stack, starts it with throwaway secrets and a stand-in S3, and checks
# it end to end: every service healthy, demo data, the smoke test, and a backup that restores.
# Used by CI; run it locally to try a change to the deployment. KEEP_STACK=1 leaves it running.
set -euo pipefail
cd "$(dirname "$0")/../.."

export COMPOSE_PROJECT=${COMPOSE_PROJECT:-cartizen-stacktest}
export COMPOSE_PROJECT_NAME=$COMPOSE_PROJECT
port=${GATEWAY_PORT:-8080}
work=$(mktemp -d)
compose() {
  infrastructure/scripts/compose-prod.sh -f infrastructure/ci/compose.ci.yml --env-file "$work/env" "$@"
}
cleanup() {
  local status=$?
  if [[ $status -ne 0 ]]; then
    compose ps -a || true
    compose logs --tail 60 || true
  fi
  if [[ ${KEEP_STACK:-0} != 1 ]]; then compose down --volumes --remove-orphans >/dev/null 2>&1 || true; fi
  rm -rf "$work"
  exit "$status"
}
trap cleanup EXIT

echo '== Building the backup image and a throwaway encryption key'
docker build -q -t "$COMPOSE_PROJECT-backup" infrastructure/backup >/dev/null
key=$(docker run --rm --entrypoint age-keygen "$COMPOSE_PROJECT-backup" 2>/dev/null)
identity=$(grep AGE-SECRET-KEY <<<"$key")
recipient=$(grep -o 'age1[a-z0-9]*' <<<"$key")
cat >"$work/env" <<ENV
SITE_URL=http://localhost:$port
POSTGRES_PASSWORD=$(openssl rand -hex 24)
REDIS_PASSWORD=$(openssl rand -hex 24)
AUTH_SECRET=$(openssl rand -hex 32)
BACKUP_AGE_RECIPIENT=$recipient
BACKUP_S3_PROVIDER=Rclone
BACKUP_S3_ENDPOINT=http://s3:8333
BACKUP_S3_BUCKET=backups
BACKUP_S3_ACCESS_KEY_ID=ci-access-key
BACKUP_S3_SECRET_ACCESS_KEY=ci-secret-key
ENV

echo '== Building and starting the stack'
compose up -d --build --quiet-pull --wait --wait-timeout 300

echo '== Adding the demo catalogue'
compose run --rm -e NODE_ENV=development migrate prisma db seed | tail -n 2
compose exec -T redis redis-cli FLUSHDB >/dev/null # the category tree was cached before the seed

echo '== Creating an administrator with the command from docs/DEPLOYMENT.md'
compose exec -T -e ADMIN_EMAIL=admin@stack.example -e ADMIN_NAME='Stack Admin' \
  -e ADMIN_PASSWORD="$(openssl rand -hex 16)" api node dist/cli/create-admin.js

echo '== Smoke test'
infrastructure/scripts/smoke.sh "http://localhost:$port"

echo '== Backup and restore'
compose exec -T backup backup once
compose exec -T -e BACKUP_AGE_IDENTITY="$identity" backup backup verify
echo '== The production stack works'
