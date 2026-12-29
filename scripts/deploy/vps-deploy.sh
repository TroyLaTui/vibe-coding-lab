#!/usr/bin/env bash
# Runs on the VPS. The deploy job copies it to a temporary file there and runs:
#   bash <file> <checkout path> [fresh]
# "fresh" moves the app to a new, empty database volume with new secrets and leaves the old volume
# untouched; the lessons and the Shop are then loaded from the repository.
# Touches only this app's checkout, its Compose project and the backup folder.
# Never prints secret values: the job log of a public repository is public.
set -euo pipefail
# Commands such as docker compose exec read stdin; give them nothing so they cannot swallow input.
exec </dev/null
app_dir=$1
fresh=${2:-}
repo=https://github.com/TroyLaTui/vibe-coding-lab.git
backups=/opt/vibe-coding-lab-backups
cd "$app_dir"
umask 077

say() { printf '\n== %s\n' "$*"; }
env_has() { grep -qE "^$1=.+" .env; }
env_set() { printf '%s=%s\n' "$1" "$2" >> .env; }
env_replace() { sed -i "/^$1=/d" .env; env_set "$1" "$2"; }
env_get() { { grep -E "^$1=" .env || true; } | tail -1 | cut -d= -f2-; }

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

if [ "$fresh" = fresh ]; then
  say "New database"
  old_volume=$(env_get POSTGRES_VOLUME); old_volume=${old_volume:-vibe-coding-lab_todo_postgres_data}
  new_volume="sun_academy_db_$(date +%Y%m%d%H%M)"
  docker compose stop db >/dev/null 2>&1 || true
  docker compose rm -f db >/dev/null 2>&1 || true
  env_replace POSTGRES_VOLUME "$new_volume"
  env_replace POSTGRES_PASSWORD "$(openssl rand -hex 32)"
  env_replace JWT_SECRET "$(openssl rand -hex 32)"
  mkdir -p "$backups"
  echo "$(date -Is) The app moved from volume $old_volume to $new_volume. $old_volume is kept, unused." >> "$backups/README.txt"
  echo "Now using $new_volume with new secrets. The old volume $old_volume is kept and no longer used."
fi
volume=$(env_get POSTGRES_VOLUME); volume=${volume:-vibe-coding-lab_todo_postgres_data}
volume_has_data=$(docker run --rm -v "$volume":/d:ro alpine sh -c 'test -f /d/PG_VERSION && echo yes || echo no' 2>/dev/null || echo no)
if ! env_has POSTGRES_PASSWORD; then
  if [ "$volume_has_data" = yes ]; then
    echo "The database already holds data but no POSTGRES_PASSWORD is known. Stopping without changes."; exit 1
  fi
  env_set POSTGRES_PASSWORD "$(openssl rand -hex 32)"; echo "New POSTGRES_PASSWORD generated for an empty database"
fi
env_has JWT_SECRET || { env_set JWT_SECRET "$(openssl rand -hex 32)"; echo "New JWT_SECRET generated"; }
# Google sign-in needs the same public client ID in the frontend build and the backend.
if ! env_has GOOGLE_CLIENT_ID && env_has VITE_GOOGLE_CLIENT_ID; then
  env_set GOOGLE_CLIENT_ID "$(env_get VITE_GOOGLE_CLIENT_ID)"; echo "GOOGLE_CLIENT_ID copied from VITE_GOOGLE_CLIENT_ID"
fi
if [ "$(env_get GOOGLE_CLIENT_ID)" != "$(env_get VITE_GOOGLE_CLIENT_ID)" ]; then
  echo "Warning: GOOGLE_CLIENT_ID and VITE_GOOGLE_CLIENT_ID differ, so Google sign-in will fail."
fi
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
# The backend applies them when it starts; wait until every migration in the checkout is done.
expected=$(find fullstack-todo-app-jwt-authentication/prisma/migrations -mindepth 1 -maxdepth 1 -type d | wc -l)
applied=0
for i in $(seq 1 60); do
  applied=$(docker compose exec -T db psql -U postgres -d todo_app -Atc "select count(*) from _prisma_migrations where finished_at is not null" 2>/dev/null || echo 0)
  [ "$applied" = "$expected" ] && break
  sleep 5
done
echo "$applied of $expected migrations applied"
if [ "$applied" != "$expected" ]; then
  docker compose logs --no-color --tail 40 backend 2>&1 | sed -E 's#(postgres(ql)?://)[^ ]*#\1***#g'
  exit 1
fi

say "Lessons"
if [ "$(docker compose exec -T db psql -U postgres -d todo_app -Atc 'select count(*) from tenses')" = 0 ]; then
  docker compose exec -T db psql -1 -q -v ON_ERROR_STOP=1 -U postgres -d todo_app < scripts/deploy/content-present-simple.sql
  echo "Loaded $(docker compose exec -T db psql -U postgres -d todo_app -Atc 'select count(*) from questions') questions"
else
  echo "Lessons already present: nothing loaded"
fi

say "Shop"
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d todo_app < scripts/admin/shop-catalog.sql 2>&1 | { grep -E 'NOTICE|ERROR' || true; } | sed 's/.*NOTICE: *//'

say "Health"
port=$(env_get FRONTEND_PORT); port=${port##*:}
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
