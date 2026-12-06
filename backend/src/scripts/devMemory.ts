import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import {
  startInventoryHoldCleanupWorker,
  stopInventoryHoldCleanupWorker,
} from '../jobs/inventoryHoldCleanup.job';
import { runSeed } from './seed';
import { logger } from '../utils/logger';

async function startLocalMemoryServer() {
  logger.info('Starting in-memory MongoDB Replica Set for local preview...');
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri();

  await connectDatabase(uri);
  await runSeed();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Tripora API (memory-db) listening on http://localhost:${env.PORT}`);
  });

  startInventoryHoldCleanupWorker();

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down local preview server...`);
    stopInventoryHoldCleanupWorker();
    server.close(async () => {
      await disconnectDatabase();
      await replSet.stop();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startLocalMemoryServer().catch((err) => {
  logger.error('Failed to start local memory server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
