import 'dotenv/config';
import { prisma } from './config/prisma';
import { finalizeExpiredAttempts } from './services/attemptExpiry';

finalizeExpiredAttempts()
  .then(result => {
    console.log(JSON.stringify(result));
    if (result.failed) process.exitCode = 1;
  })
  .catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
