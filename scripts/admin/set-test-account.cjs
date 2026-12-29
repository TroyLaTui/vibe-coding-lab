// Marks an account as test data so rankings leave it out. Nothing is deleted.
const path = require('node:path');
const backend = path.resolve(__dirname, '../../fullstack-todo-app-jwt-authentication');
const { PrismaClient } = require(path.join(backend, 'node_modules/@prisma/client'));
const { z } = require(path.join(backend, 'node_modules/zod'));

const argsSchema = z.tuple([z.string().trim().toLowerCase().email().max(254), z.enum(['on', 'off'])]);

async function setTestAccount(db, args) {
  const [email, flag] = argsSchema.parse(args);
  return db.user.update({ where: { email }, data: { isTest: flag === 'on' }, select: { email: true, isTest: true } });
}

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('Explicit DATABASE_URL required.');
  const db = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } });
  try {
    console.log(JSON.stringify(await setTestAccount(db, process.argv.slice(2))));
  } finally {
    await db.$disconnect();
  }
}

module.exports = { setTestAccount };
if (require.main === module) {
  main().catch(error => {
    const messages = { ZodError: 'Usage: node scripts/admin/set-test-account.cjs <email> <on|off>', P2025: 'User not found.' };
    console.error(messages[error.code || error.name] || 'Could not update the account. Check the explicit database configuration.');
    process.exitCode = 1;
  });
}
