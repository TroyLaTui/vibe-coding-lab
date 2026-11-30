# Database configuration audit

This records the tracked configuration before the cutover. Password values are omitted. The repository contained one Compose file and no tracked private `.env` file. Personal overrides must be checked on the machine where they exist.

| File | Previous database target or behavior |
| --- | --- |
| `docker-compose.yml` | PostgreSQL 16 Alpine. Backend target `postgresql://postgres:***@db:5432/todo_app`; host mapping `5433:5432`; initialized as database `todo_app`, role `postgres`; project-scoped `todo_postgres_data` volume. Adminer defaulted to `db`. |
| `docker.env.example` | Supplied a `POSTGRES_PASSWORD` placeholder for the Compose URL and PostgreSQL initialization. |
| `fullstack-todo-app-jwt-authentication/.env.example` | `postgresql://postgres:***@localhost:5433/todo_app`. |
| `frontend/.env.example` | API URL `http://localhost:4000`; no PostgreSQL settings. |
| `fullstack-todo-app-jwt-authentication/src/server.ts`, `src/config/env.ts`, `src/config/prisma.ts`, `prisma/schema.prisma` (all in the backend) | Runtime loaded dotenv from its working directory. Environment validation and the Prisma datasource require `DATABASE_URL`. Prisma Client inherits the datasource. |
| `fullstack-todo-app-jwt-authentication/Dockerfile` | Ran pending Prisma migrations automatically against the injected URL before starting Express. |
| `.vscode/mcp.json` | Separate read-only MCP client hardcoded to `postgresql://mcp_readonly:***@localhost:5432/todo_app`. It now prompts for its dedicated read-only URL. |
| `fullstack-todo-app-jwt-authentication/prisma/seed.ts`, `prisma/publishPresentSimpleLevel1.ts`, `prisma/verifyPublishedPresentSimpleLevel1.ts` (backend) | Prisma datasource or explicit `DATABASE_URL` from the process/local environment. |
| `fullstack-todo-app-jwt-authentication/prisma/publishPresentSimpleLevel2.ts`, `prisma/publishPresentSimpleLevel3.ts`, `src/curriculum/localPublicationSafety.ts` (backend) | Publication guard and command-line tools require `localhost:5432/todo_app` with the `public` schema; credentials come from `DATABASE_URL`. |
| `scripts/qa/level3-uat-environment.cjs`, `scripts/qa/level3-ux-environment.cjs`, `scripts/qa/level4-fix-environment.cjs`, `scripts/qa/level5-environment.cjs` | Read the former backend `.env`; verify `localhost:5432/todo_app` as the source and use disposable `todo_app_coin_test_*` databases for QA. |
| `scripts/qa/level4-publication-browser.cjs`, `scripts/qa/level4-publication-checks.cjs`, `scripts/qa/level4-publication-preflight.cjs`, `scripts/qa/level5-publication-browser.cjs`, `scripts/qa/level5-publication-preflight.cjs`, `scripts/qa/publish-level4-local.cjs`, `scripts/qa/publish-level5-local.cjs` | Read the former backend `.env`; local publication tooling uses the same guarded `localhost:5432/todo_app` target. |
| `scripts/qa/level5-boss-privacy-browser.cjs`, `scripts/qa/level5-browser.cjs` | Read the former backend `.env` and select the recorded QA clone. |
| `scripts/qa/level5-publication-process.ps1` | Checks for PostgreSQL connections on port `5432`. |
| `scripts/admin/seed-shop-sample.cjs`, `scripts/admin/set-role.cjs`, `scripts/admin/set-shop-policy.cjs` | Require an explicit process `DATABASE_URL` for these write operations. |
| `scripts/deploy/verify-local.cjs` | Read the former backend `.env` for a loopback source; creates a disposable `todo_app_coin_test_*` for deployment verification. |
| `scripts/deploy/database.cjs`, `scripts/deploy/neon-vercel.cjs`, `docs/DEPLOYMENT.md` | Separate hosted deployment. The bootstrap accepts a verified direct Neon host and `neondb` through `DEPLOY_DATABASE_URL`; Vercel injects its own `DATABASE_URL`. The OAuth configuration command also read the former backend `.env` for a client ID. |
| `.github/workflows/ci-cd.yml` | CI injects `postgresql://postgres:***@localhost:5432/todo_app_coin_test_<run id>?schema=public` and tests against temporary PostgreSQL 16. |
| Backend `src/tests/{dashboardIntegration,dashboardStreakMigration,level2AttemptIntegration,level2Publication,level3AttemptIntegration,level3Publication,level4AttemptIntegration,level5AttemptIntegration,shopAdminScripts,shopIntegration,shopMigration,streakService,teacherQuestionAuthoringIntegration,teacherQuestionMigration}.test.ts` | Use an injected `DATABASE_URL` with loopback, port `5432`, and disposable-database checks. |
| Backend `src/tests/{env,localPublicationSafety,productionBoundary}.test.ts` | Fixture strings for the connection checks use `localhost:5432/todo_app`, intentionally invalid targets, or `localhost/unused`. |
| `docs/docker-deployment.md`, `frontend/MIGRATION.md`, `AGENTS.md` | Documented the old separate environment files and/or port `5433`. |

The host-port conflict was `5433` in the backend example and former Compose mapping versus `5432` in the local tools. Both tracked examples used the name `todo_app`; the wrong database's actual name was supplied as a placeholder. The old Compose file could create its project-scoped volume, so the checkout cannot establish which local volume contains the data. The cutover requires the exact existing volume name for Docker. The repo's local evidence identifies `todo_app` as the likely old name. Verify the old database, role and storage locally.

## Migrations

The 13 checked-in SQL migrations are unchanged. No migration was run for this PR. The feature migrations are additive with supporting types, indexes, foreign keys, and inserts into new tables. The migration plan checks applied names and checksums and stops if older, changed, or newly unreviewed migrations are pending.

| Migration | Existing tables or types affected |
| --- | --- |
| `20260809000000_google_oauth_addition` | Relaxes the existing `users.password_hash` nullability, adds `google_id` and a unique index. Review separately if pending. |
| `20260811034700_add_role_field`, `20260824044436_add_quiz_models` | Add defaulted role and coin columns to `users`. |
| `20260829172819_add_level_name`, `20260830081702_add_is_boss_to_level` | Add defaulted columns to `levels`. |
| `20260930000000_boss_foundation` | Adds a unique index on existing `levels(tense_id, order)`. It can fail if duplicates exist. |
| `20261010000000_level_attempt_engine` | Adds columns and indexes to existing `questions`. |
| `20261011000000_coin_economy_v1` | Adds columns/indexes to existing `coin_transactions`, `level_attempts`, and `boss_attempts`; copies claims into the new table. |
| `20261125000000_outcomes_dashboard` | Adds `users.streak_freeze_count` and backfills the new `daily_activities` table. |
| `20261126000000_dashboard_streak_state` | Creates streak and milestone tables, populates them from existing records. |
| `20261129000000_teacher_question_authoring` | Extends the existing `Role` enum; adds columns, nullable foreign keys and indexes to existing `questions`. These constraints and indexes can lock the table during application. |
| `20261130000000_shop_redemptions` | Creates shop tables, with references from the new redemption table to existing `users`. |
| `20260805000000_init` | Creates the initial tables and supporting constraints. A database missing Prisma history needs separate reconciliation. |

Existing-table DDL and data backfills can take locks or time. Keep writers paused until row counts are verified. The cutover deliberately excludes the seed, admin and QA provisioning scripts.
