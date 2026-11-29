import { app } from './app.js';
import { getConfig } from './config/env.js';
import { prisma } from './db/prisma.js';

const config = getConfig();
const server = app.listen(config.PORT, () => {
  console.info(`VOTOI API listening on port ${config.PORT}`);
});

async function shutdown(signal: string) {
  console.info(`${signal} received; closing API`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
