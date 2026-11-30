const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const { join, resolve } = require('node:path');

const root = resolve(__dirname, '..');
const backend = 'fullstack-todo-app-jwt-authentication';
const schemaPath = join(backend, 'prisma', 'schema.prisma');
const migrationDir = join(root, backend, 'prisma', 'migrations');
const reviewedPending = new Map([
  ['20261125000000_outcomes_dashboard', '352f7470c1d648dc90e87dcbe6695d842100900f25fc991a4a1b8fcc4d9d90ed'],
  ['20261126000000_dashboard_streak_state', '03b7e99d3d2aeef97edd58b9ef86e2402991659625c1cc1030a0f1d0a56a38a9'],
  ['20261129000000_teacher_question_authoring', 'f35f28ea7c9b68fa12073feb527aabc068e75d8aac3fc523312dd8a56b2abdc6'],
  ['20261130000000_shop_redemptions', '697d4061d0916490fb6f6735662d47978a7ea123416fd60d703fdca1b885261a'],
]);

function getTarget() {
  const { parse } = require(join(root, backend, 'node_modules', 'dotenv'));
  const { DATABASE_URL } = parse(readFileSync(join(root, '.env')));
  try {
    const url = new URL(DATABASE_URL);
    const name = decodeURIComponent(url.pathname.slice(1));
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    if (!['postgresql:', 'postgres:'].includes(url.protocol) || url.hostname !== 'localhost' ||
        url.port !== '5432' || !name || name === 'old_db_name' || !user || user === 'old_db_user' ||
        password === 'replace-with-existing-password' || [name, user, password].some(value => value.includes('\0')) || url.hash ||
        !['', '?schema=public'].includes(url.search)) throw new Error();
    return { url: DATABASE_URL, name, user, password };
  } catch {
    throw new Error('Set DATABASE_URL in the root .env to the existing localhost:5432 database and role (schema public).');
  }
}

function run(command, args, env, capture = false) {
  const result = spawnSync(command, args, {
    cwd: root, env, encoding: 'utf8', stdio: ['ignore', capture ? 'pipe' : 'inherit', 'inherit'],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed (exit ${result.status ?? result.signal}).`);
  return result.stdout;
}

function plan(query) {
  const rows = JSON.parse(query(`
    SELECT coalesce(json_agg(m ORDER BY started_at), '[]'::json)
    FROM (SELECT migration_name, checksum, started_at, finished_at, rolled_back_at
          FROM public._prisma_migrations) m;`));
  const names = readdirSync(migrationDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
  const checksum = name => createHash('sha256')
    .update(readFileSync(join(migrationDir, name, 'migration.sql'))).digest('hex');
  const applied = new Set();
  for (const row of rows) {
    const name = row.migration_name;
    if (!row.finished_at || row.rolled_back_at || !names.includes(name) || applied.has(name) ||
        checksum(name) !== row.checksum) {
      throw new Error(`Migration history needs review: ${name}.`);
    }
    applied.add(name);
  }
  const firstPending = names.findIndex(name => !applied.has(name));
  const pending = firstPending === -1 ? [] : names.slice(firstPending);
  if (!applied.size || pending.some(name => applied.has(name))) {
    throw new Error('Migration history must be a nonempty, contiguous prefix of the repository migrations.');
  }
  for (const name of pending) {
    const reviewed = reviewedPending.get(name) === checksum(name);
    console.log(`${name}${reviewed ? '' : ' (separate review required)'}`);
  }
  if (!pending.length) console.log('No pending migrations.');
  return { pending, reviewed: pending.every(name => reviewedPending.get(name) === checksum(name)) };
}

function main() {
  const [action, file] = process.argv.slice(2);
  const { url, name, user, password } = getTarget();
  const pgEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('PG'))),
    PGHOST: 'localhost', PGPORT: '5432', PGDATABASE: name, PGUSER: user, PGPASSWORD: password,
    PGCONNECT_TIMEOUT: '5', PGOPTIONS: '-c default_transaction_read_only=on -c search_path=public',
  };
  const psql = ['-XwqAt', '--set=ON_ERROR_STOP=1'];
  const query = sql => run('psql', [...psql, '--command', sql], pgEnv, true).trim();
  switch (action) {
    case 'identity':
      console.log(query("SELECT format('%s | %s | %s:%s | %s', current_database(), current_user, inet_server_addr(), inet_server_port(), current_setting('server_version'));"));
      break;
    case 'counts':
      run('psql', [...psql, '--file', join(__dirname, 'db-row-counts.sql')], pgEnv);
      break;
    case 'dump':
      if (!file) throw new Error('Use scripts/backup-db.sh to write an archive.');
      run('pg_dump', ['-Fc', '--no-password', '--file', file], pgEnv);
      break;
    case 'plan':
      if (!plan(query).reviewed) process.exitCode = 1;
      break;
    case 'migrate': {
      const { pending, reviewed } = plan(query);
      if (!reviewed) throw new Error('Pending migration SQL falls outside the reviewed cutover.');
      if (!pending.length) break;
      run(process.execPath, [
        join(root, backend, 'node_modules', 'prisma', 'build', 'index.js'),
        'migrate', 'deploy', '--schema', schemaPath,
      ], { ...process.env, DATABASE_URL: url });
      break;
    }
    default:
      throw new Error('Expected identity, counts, plan, or migrate.');
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
