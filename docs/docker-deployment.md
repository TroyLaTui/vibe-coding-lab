# Docker deployment

Start the stack on the server:

```sh
docker compose up -d --build
```

Copy `docker.env.example` to `.env` in the repository root on the VPS, then set `POSTGRES_PASSWORD` and `JWT_SECRET` to separate random values. These values are required by Compose; it will stop with an error if either is missing. Do not commit the server's `.env` file.

The frontend is available at `http://SERVER_IP:5003` by default. PostgreSQL listens on port `5432` inside the Docker network and is published as host port `5433`. The backend and Adminer connect to it as `db:5432`.

Adminer is published on the server's loopback interface at port `18080`, so it is not reachable directly from the network. From your workstation, open an SSH tunnel:

```sh
ssh -N -L 18080:127.0.0.1:18080 USER@SERVER_IP
```

Then open `http://127.0.0.1:18080`. In Adminer use system `PostgreSQL`, server `db:5432`, username `postgres`, database `todo_app`, and the `POSTGRES_PASSWORD` configured for the deployment. Local tools can connect to the host at port `5433`.

Ports can be changed through the server's Compose `.env` file:

```dotenv
FRONTEND_PORT=5003
ADMINER_PORT=18080
```

`FRONTEND_PORT` is published on all host interfaces. `ADMINER_PORT` remains bound to `127.0.0.1`; change only its number, and forward the same number on the left and right sides of the SSH `-L` option. PostgreSQL remains private regardless of its internal port.

## GitHub Actions deployment

The workflow in `.github/workflows/ci-cd.yml` runs on pull requests to `master` and pushes to `master`. CI installs dependencies, parses all frontend JS/JSX source, type-checks the backend without emitting build files, and runs frontend and backend tests. CI does not build production bundles or Docker images.

The deploy job runs only when started by hand (Actions → CI and deploy → Run workflow on `master`), after the checks pass. It sends `scripts/deploy/vps-deploy.sh` to the VPS over SSH. The script backs up the database to `/opt/vibe-coding-lab-backups` (last 10 kept), moves the checkout to `origin/master`, rebuilds and restarts the Compose project, waits for migrations, opens the Shop once and checks that the API answers. Hand edits to `docker-compose.yml` on the server are kept with `git stash`, and the database password they held is copied into `.env` first. Until a reverse proxy serves HTTPS, the frontend listens on `127.0.0.1:5003` only, because the app accepts logins over HTTPS only.

Recommended VPS setup: create a dedicated Linux account named `deploy`, check out this repository at `/opt/vibe-coding-lab`, and allow that account to run Docker Compose. The account needs write access to the checkout so `git pull` can update it. Use a strong unique SSH password and keep it only in GitHub Actions Secrets.

Configure these repository Actions secrets:

- `DEPLOY_HOST`: VPS hostname or IP.
- `DEPLOY_USER`: SSH account on the VPS.
- `DEPLOY_PASSWORD`: SSH password for that account.
- `DEPLOY_KNOWN_HOSTS`: trusted `known_hosts` entry for the VPS. Obtain it with `ssh-keyscan -H VPS_IP` and verify the host key fingerprint with your VPS provider before saving it.

Configure this Actions variable:

- `DEPLOY_PATH`: absolute path to the checked-out repository on the VPS, for example `/opt/vibe-coding-lab`.

The VPS must have SSH password authentication enabled, Docker Compose installed, the repository checked out at `DEPLOY_PATH` on branch `master`, and Git credentials configured there if the repository is private. Keep the deployment `.env` file on the VPS; the workflow does not copy secrets or environment files. Merging a pull request into `master` creates a push event, so it runs CI and then deploys after the checks pass; direct pushes to `master` follow the same path.

## Shop catalogue

After `docker compose up`, the deploy job waits for the backend's migrations, then runs `scripts/admin/shop-catalog.sql`. That SQL opens the Shop only when it has no policy yet; once the Shop is configured it changes nothing, so edits made in the admin pages are kept. To change the starting catalogue, edit `scripts/admin/shop-catalog.json`, then run `node scripts/admin/shop-catalog-sql.cjs` and commit both files.

## Lessons and a fresh database

On an empty database the deploy script loads `scripts/deploy/content-present-simple.sql` (the approved Present Simple banks: 5 Levels × 40 questions and the Boss). Regenerate it with `node scripts/deploy/content-sql.cjs` against an empty, migrated `todo_app_coin_test_<n>` database after the banks change.

Run the deploy with **fresh_database** ticked to move the app to a new, empty volume (`POSTGRES_VOLUME` in the server `.env`) with a new database password and `JWT_SECRET`. The old volume is kept and noted in `/opt/vibe-coding-lab-backups/README.txt`. Everyone signs in again, and accounts from the old database do not carry over.
