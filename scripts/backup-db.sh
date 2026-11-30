#!/usr/bin/env bash
set -euo pipefail
umask 077

root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
backup_dir="$root/.local-backups"
mkdir -p -- "$backup_dir"
timestamp=$(date -u '+%Y%m%dT%H%M%SZ')
archive=$(mktemp "$backup_dir/postgres-$timestamp-XXXXXX")
trap 'rm -f -- "$archive"' EXIT

node "$root/scripts/local-db.cjs" dump "$archive"
pg_restore --list "$archive" >/dev/null
ln -- "$archive" "$archive.dump"
printf '%s\n' "$archive.dump"
