#!/bin/sh
# Encrypted, off-server backups of the Cartizen database.
#
#   backup schedule              back up now, then every BACKUP_INTERVAL_HOURS (the default)
#   backup once                  back up now
#   backup list                  list the stored backups, oldest first
#   backup restore NAME|latest TARGET_URL
#                                restore into an empty database (FORCE=1 replaces its content)
#   backup verify                restore the latest backup into a scratch database, compare, drop it
#   backup check                 healthy when the last backup is recent enough
#
# Backups are encrypted with the age public key BACKUP_AGE_RECIPIENT before they leave the
# server. Its private key lives offline and is passed only to restore and verify, as
# BACKUP_AGE_IDENTITY, so somebody who takes over the server can't read old backups.
#
# Destination: BACKUP_DESTINATION is an rclone path such as "s3:my-bucket/cartizen", with the
# remote configured through RCLONE_CONFIG_S3_* variables (see docs/DEPLOYMENT.md).
set -eu
set -o pipefail

: "${DATABASE_URL:?}" "${BACKUP_DESTINATION:?}"
INTERVAL_HOURS=${BACKUP_INTERVAL_HOURS:-24}
KEEP_DAYS=${BACKUP_KEEP_DAYS:-30}
MARKER=/tmp/last-backup-ok
PREFIX=cartizen-
SUFFIX=.dump.age

log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) backup: $*"; }

# Writes BACKUP_AGE_IDENTITY to a private file and prints its path.
identity_file() {
  : "${BACKUP_AGE_IDENTITY:?pass the private key as BACKUP_AGE_IDENTITY to restore}"
  file=$(mktemp)
  chmod 600 "$file"
  printf '%s\n' "$BACKUP_AGE_IDENTITY" >"$file"
  echo "$file"
}

# Prints DATABASE-style URL $1 with its database name replaced by $2.
with_database() {
  base=${1%%\?*}
  query=${1#"$base"}
  echo "${base%/*}/$2$query"
}

once() {
  : "${BACKUP_AGE_RECIPIENT:?set the age public key BACKUP_AGE_RECIPIENT}"
  name="$PREFIX$(date -u +%Y%m%dT%H%M%SZ)$SUFFIX"
  log "dumping to $name"
  pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" |
    age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" |
    rclone rcat --quiet "$BACKUP_DESTINATION/$name"
  size=$(rclone size --json "$BACKUP_DESTINATION/$name" | sed -n 's/.*"bytes":\([0-9]*\).*/\1/p')
  [ "${size:-0}" -gt 0 ] || { log "the stored backup is empty"; return 1; }
  rclone delete --quiet --min-age "${KEEP_DAYS}d" --include "$PREFIX*$SUFFIX" "$BACKUP_DESTINATION"
  touch "$MARKER"
  log "done: $name, $size bytes; backups older than $KEEP_DAYS days removed"
  if [ -n "${BACKUP_HEARTBEAT_URL:-}" ]; then
    wget -q -O /dev/null -T 10 "$BACKUP_HEARTBEAT_URL" || log "could not reach the heartbeat URL"
  fi
}

list() {
  rclone lsf --include "$PREFIX*$SUFFIX" "$BACKUP_DESTINATION" | sort
}

restore() {
  name=${1:?name a backup or say latest}
  target=${2:?give the URL of the database to restore into}
  [ "$name" = latest ] && name=$(list | tail -n 1)
  [ -n "$name" ] || { log "there are no backups"; return 1; }
  tables=$(psql --dbname="$target" -tAc \
    "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
  clean=""
  if [ "$tables" != 0 ]; then
    [ "${FORCE:-0}" = 1 ] || { log "the target has $tables tables; FORCE=1 replaces them"; return 1; }
    clean="--clean --if-exists"
  fi
  key=$(identity_file)
  log "restoring $name"
  # shellcheck disable=SC2086
  rclone cat "$BACKUP_DESTINATION/$name" | age --decrypt --identity "$key" |
    pg_restore --no-owner --no-privileges --exit-on-error --single-transaction $clean \
      --dbname="$target"
  rm -f "$key"
  log "restored $name"
}

verify() {
  scratch=cartizen_restore_check
  target=$(with_database "$DATABASE_URL" "$scratch")
  psql --dbname="$DATABASE_URL" -qc "DROP DATABASE IF EXISTS $scratch" -c "CREATE DATABASE $scratch"
  trap 'psql --dbname="$DATABASE_URL" -qc "DROP DATABASE IF EXISTS $scratch"' EXIT
  restore latest "$target"
  count="SELECT (SELECT count(*) FROM _prisma_migrations) || ' migrations, ' ||
    (SELECT count(*) FROM products) || ' products, ' || (SELECT count(*) FROM orders) ||
    ' orders, ' || (SELECT count(*) FROM users) || ' users'"
  log "live:     $(psql --dbname="$DATABASE_URL" -tAc "$count")"
  log "restored: $(psql --dbname="$target" -tAc "$count")"
  log "the restore works; the scratch database is dropped"
}

check() {
  [ -n "$(find "$MARKER" -mmin -$(((INTERVAL_HOURS + 1) * 60)) 2>/dev/null)" ]
}

schedule() {
  while true; do
    if once; then
      sleep $((INTERVAL_HOURS * 3600))
    else
      log "FAILED; trying again in 15 minutes"
      sleep 900
    fi
  done
}

command=${1:-schedule}
[ $# -gt 0 ] && shift
case "$command" in
  schedule | once | list | restore | verify | check) "$command" "$@" ;;
  *) sed -n '2,20p' "$0" >&2; exit 2 ;;
esac
