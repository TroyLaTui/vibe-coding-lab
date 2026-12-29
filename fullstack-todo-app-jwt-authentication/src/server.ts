import 'dotenv/config';
import { app } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { startExpirySweeper } from './services/attemptExpiry';

let stopSweeper = () => {};
const server = app.listen(env.PORT, () => {
  console.log(`Server listening on port ${env.PORT}`);
  void checkDatabase();
  stopSweeper = startExpirySweeper();
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code === 'EADDRINUSE') {
    console.error(
      `\nPort ${env.PORT} is already in use: another backend is probably still running.\n` +
        `Stop it (Ctrl+C in its terminal), or find it with:\n` +
        `  Get-NetTCPConnection -LocalPort ${env.PORT} -State Listen | Select-Object OwningProcess\n` +
        `or start this one on another port: $env:PORT=4001; npm run dev\n`,
    );
    process.exit(1);
  }
  throw error;
});

// Fail loudly at startup instead of answering every request with an error.
async function checkDatabase() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('Database connection OK');
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n').find((line) => line.trim()) : String(error);
    console.error(
      `\nCannot reach the database in DATABASE_URL: ${reason}\n` +
        `Check host/port/database in .env (local dev uses localhost, Docker uses the "db" service).\n`,
    );
  }
}

const shutdown = () => {
  stopSweeper();
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0));
  });
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
