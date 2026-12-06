import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import {
  startInventoryHoldCleanupWorker,
  stopInventoryHoldCleanupWorker,
} from './jobs/inventoryHoldCleanup.job';
import { logger } from './utils/logger';

async function bootstrap() {
  await connectDatabase();
  const app = createApp();

  const server = app.listen(env.PORT, () => {
    logger.info(`Tripora API listening on port ${env.PORT}`, { env: env.NODE_ENV });
  });

  startInventoryHoldCleanupWorker();

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully`);
    stopInventoryHoldCleanupWorker();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start Tripora backend', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
