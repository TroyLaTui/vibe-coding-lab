#!/usr/bin/env bash
# Runs on the VPS. The deploy job copies it to a temporary file there and runs: bash <file> <checkout path>.
# Touches only this app's checkout, its Compose project and the backup folder.
# Never prints secret values: the job log of a public repository is public.
set -euo pipefail
# Commands such as docker compose exec read stdin; give them nothing so they cannot swallow input.
exec </dev/null
app_dir=$1
repo=https://github.com/TroyLaTui/vibe-coding-lab.git
backups=/opt/vibe-coding-lab-backups
cd "$app_dir"
umask 077

say() { printf '\n== %s\n' "$*"; }
env_has() { grep -qE "^$1=.+" .env; }
env_set() { printf '%s=%s\n' "$1" "$2" >> .env; }

say "Checkout"
git remote get-url origin >/dev/null 2>&1 || git remote add origin "$repo"
touch .env && chmod 600 .env

# A hand-edited docker-compose.yml may hold the values the database was created with.
# Copy them into .env before the committed file replaces it, so existing data stays reachable.
if ! git diff --quiet -- docker-compose.yml; then
  config=$(docker compose config --format json 2>/dev/null || true)
  for pair in db:POSTGRES_PASSWORD backend:JWT_SECRET; do
    service=${pair%%:*} key=${pair#*:}
    env_has "$key" && continue
    value=$(printf '%s' "$config" | python3 -c "import json,sys; print(json.load(sys.stdin)['services']['$service']['environment']['$key'])" 2>/dev/null || true)
    if [ -n "$value" ]; then env_set "$key" "$value"; echo "$key copied from the edited compose file"; fi
  done
  git stash push -m "server edits before deploy $(date +%F-%H%M)" -- docker-compose.yml >/dev/null
  echo "Edited docker-compose.yml saved with git stash"
fi

volume_has_data=$(docker run --rm -v vibe-coding-lab_todo_postgres_data:/d:ro alpine sh -c 'test -f /d/PG_VERSION && echo yes || echo no' 2>/dev/null || echo no)
if ! env_has POSTGRES_PASSWORD; then
  if [ "$volume_has_data" = yes ]; then
    echo "The database already holds data but no POSTGRES_PASSWORD is known. Stopping without changes."; exit 1
  fi
  env_set POSTGRES_PASSWORD "$(openssl rand -hex 32)"; echo "New POSTGRES_PASSWORD generated for an empty database"
fi
env_has JWT_SECRET || { env_set JWT_SECRET "$(openssl rand -hex 32)"; echo "New JWT_SECRET generated"; }
# Until a reverse proxy serves HTTPS for the app, listen on the server only: the app requires HTTPS.
env_has FRONTEND_PORT || { env_set FRONTEND_PORT 127.0.0.1:5003; echo "Frontend bound to 127.0.0.1:5003"; }

git fetch --quiet origin master
git checkout --quiet -B master FETCH_HEAD
git log -1 --format='Now at %h %s'

say "Database backup"
docker compose up -d db
for i in $(seq 1 30); do docker compose exec -T db pg_isready -U postgres -d todo_app >/dev/null 2>&1 && break; sleep 2; done
mkdir -p "$backups"
if [ "$volume_has_data" = yes ]; then
  file="$backups/todo_app-$(date +%Y%m%d-%H%M%S).dump"
  docker compose exec -T db pg_dump -U postgres -d todo_app -Fc > "$file"
  test -s "$file" && echo "Backup: $file ($(du -h "$file" | cut -f1))"
  ls -1t "$backups"/todo_app-*.dump | tail -n +11 | xargs -r rm --
else
  echo "Empty database: nothing to back up"
fi

say "Build and start"
docker compose up -d --build --remove-orphans

say "Migrations"
for i in $(seq 1 36); do
  docker compose exec -T db psql -U postgres -d todo_app -Atc "select to_regclass('public.shop_settings') is not null" 2>/dev/null | grep -qx t && break
  sleep 5
done
docker compose exec -T db psql -U postgres -d todo_app -Atc "select count(*) || ' migrations applied' from _prisma_migrations where finished_at is not null"

say "Shop"
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d todo_app < scripts/admin/shop-catalog.sql 2>&1 | { grep -E 'NOTICE|ERROR' || true; } | sed 's/.*NOTICE: *//'

say "Health"
port=$(grep -E '^FRONTEND_PORT=' .env | tail -1 | cut -d= -f2-); port=${port##*:}
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:${port:-5003}/api/tenses" || true)
  [ "$code" = 401 ] && break; sleep 3
done
echo "Frontend and API on port ${port:-5003}: HTTP $code (401 means the API answers and wants a login)"
docker compose ps --format '{{.Service}}: {{.Status}}'
if [ "$code" != 401 ]; then
  echo "The app did not answer. Last backend log lines (connection strings hidden):"
  docker compose logs --no-color --tail 40 backend 2>&1 | sed -E 's#(postgres(ql)?://)[^ ]*#\1***#g'
  exit 1
fi
