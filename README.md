# Vibe Coding Lab

## Database setup

Use the existing PostgreSQL database at `localhost:5432`. From the repository root, create a private `.env` if needed, then edit it locally.

```bash
if [ ! -e .env ]; then install -m 600 .env.example .env; fi
npm ci --prefix fullstack-todo-app-jwt-authentication
```

Set `DATABASE_URL` to `postgresql://OLD_USER:OLD_PASSWORD@localhost:5432/OLD_DATABASE` and set `JWT_SECRET`. Percent-encode reserved characters in URL credentials. Use the old database's actual credentials and keep them in the root `.env`. Move any old backend `.env` out of the app directory and clear stale shell overrides with `unset DATABASE_URL`. Frontend-only variables can still live in `frontend/.env`.

- **Native PostgreSQL.** Keep your existing PostgreSQL service running. Use the host backend command below.
- **Existing Docker volume.** Follow the [Docker setup](docs/docker-deployment.md) to start only the existing database first. The same URL works from the host and the containerized backend.

### Back up and apply reviewed migrations

Use Node.js 22 or newer and PostgreSQL client tools (`psql`, `pg_dump`, `pg_restore`) compatible with your server. Pause app writes for the comparison. From the repository root:

```bash
node scripts/local-db.cjs identity
node scripts/local-db.cjs plan
```

Confirm that the identity reports the old database and role on port 5432. Review the pending migration names against the [migration audit](docs/database-audit.md#migrations). If the plan reports a history issue or a migration that needs separate review, stop there.

```bash
(
  set -euo pipefail
  umask 077
  archive=$(scripts/backup-db.sh)
  printf 'Backup: %s\n' "$archive"
  before="${archive%.dump}.before.tsv"
  after="${archive%.dump}.after.tsv"
  node scripts/local-db.cjs counts > "$before"
  test -s "$before"
  node scripts/local-db.cjs migrate
  node scripts/local-db.cjs plan
  node scripts/local-db.cjs counts > "$after"
  awk -F '\t' '
    NR == FNR { before[$1] = $2; next }
    $1 in before {
      printf "%s\t%s -> %s\n", $1, before[$1], $2
      if ($2 != before[$1]) failed = 1
      delete before[$1]
      next
    }
    { printf "%s\tnew -> %s\n", $1, $2 }
    END {
      for (table in before) {
        printf "%s\t%s -> missing\n", table, before[table]
        failed = 1
      }
      exit failed
    }
  ' "$before" "$after"
)
```

The archive is a custom-format dump in the ignored `.local-backups/` directory. The count comparison reports new tables separately and exits unsuccessfully if an existing public table disappears or its count changes. Prisma's migration history table is excluded from row counts.

After the comparison passes, start the backend and check it from another terminal:

```bash
npm run dev --prefix fullstack-todo-app-jwt-authentication
```

```bash
curl --fail --silent --show-error http://localhost:4000/health
```

For the Docker stack, use the backend startup and verification commands in the [Docker setup](docs/docker-deployment.md).
