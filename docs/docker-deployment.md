# Docker deployment

Use this stack if your existing PostgreSQL data is in a Docker named volume. For native PostgreSQL, use the host backend in [Database setup](../README.md#database-setup).

## Start the existing PostgreSQL cluster

In the root `.env`, set `DATABASE_URL` to the existing role and database at `localhost:5432`. Set `OLD_POSTGRES_VOLUME` to the **exact** name in `docker volume ls` and `POSTGRES_IMAGE` to the official image compatible with the existing cluster. Check the old container for its image, mount destination, and `PGDATA`. Reuse its image and layout, including the PostgreSQL major version and distro variant.

```bash
docker volume ls
docker ps -a --format 'table {{.Names}}\t{{.Image}}\t{{.Mounts}}'
# Substitute the old container name, volume name and image.
docker inspect OLD_DB_CONTAINER --format '{{.Config.Image}} {{json .Mounts}}'
docker inspect OLD_DB_CONTAINER --format '{{range .Config.Env}}{{println .}}{{end}}' | sed -n '/^PGDATA=/p'
docker image inspect OLD_POSTGRES_IMAGE --format '{{json .Config.Volumes}}'
docker volume inspect OLD_VOLUME --format '{{.Name}}'
docker ps --filter volume=OLD_VOLUME --format '{{.Names}}'
```

Match `POSTGRES_VOLUME_MOUNT` to the volume path declared by the old image and `POSTGRES_DATA_DIR` to the directory where that volume contains `PG_VERSION`. For official PostgreSQL 17 and earlier images, the defaults are both `/var/lib/postgresql/data`. For official PostgreSQL 18 with the default layout, use `/var/lib/postgresql` and `/var/lib/postgresql/18/docker`, respectively. Confirm any custom image layout before proceeding.

Stop the old application containers and the PostgreSQL container that currently owns the volume, and free host port 5432 before starting this stack. If the old PostgreSQL container is already serving the correct database and you want to keep it running, use the host backend instead. The container runs PostgreSQL directly as the image's `postgres` user and requires a populated cluster. The old files must already be readable and writable by that image user. The Compose project is named `vibe-coding-lab`.

```bash
docker compose config --quiet
docker compose up -d db
```

Follow the [backup and migration steps](../README.md#back-up-and-apply-reviewed-migrations) before starting the application for the first time.

```bash
docker compose up -d --build backend frontend adminer
docker compose exec -T backend node -e 'fetch("http://localhost:4000/health").then(r => { if (!r.ok) process.exitCode = 1; return r.text(); }).then(console.log)'
```

The frontend defaults to port 5003. PostgreSQL is published on host loopback at 5432, and the backend shares the database container's network namespace so it can use the same connection URL. For Adminer, forward port 18080 over SSH when needed, then open `http://127.0.0.1:18080`. Use PostgreSQL server `db:5432` and the existing database credentials from your private `.env`. The cluster's existing authentication rules must allow the applicable TCP connections.

## GitHub Actions deployment

The workflow in `.github/workflows/ci-cd.yml` validates pull requests and pushes to `master`. VPS deployment runs on manual workflow dispatch from `master`; prepare the existing volume and root `.env`, then run the backup and migration steps on the VPS first. The deployment command starts the stack and the backend image starts Express.

The VPS checkout is configured with the `DEPLOY_PATH` Actions variable. Configure SSH using the `DEPLOY_HOST`, `DEPLOY_USER`, and `DEPLOY_PASSWORD` Actions secrets. Keep the server's `.env` on the VPS.
