import { exec } from 'child_process';
import { promisify } from 'util';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { createApp } from '../app';
import { connectDatabase, disconnectDatabase } from '../config/database';
import { env } from '../config/env';
import {
  startInventoryHoldCleanupWorker,
  stopInventoryHoldCleanupWorker,
} from '../jobs/inventoryHoldCleanup.job';
import { runSeed } from './seed';
import { logger } from '../utils/logger';

const execAsync = promisify(exec);

async function startLocalPostgresServer() {
  logger.info('Starting in-memory PGlite PostgreSQL server for local preview...');
  const pg = new PGlite();
  await pg.waitReady;

  const socketServer = new PGLiteSocketServer({
    db: pg,
    host: '127.0.0.1',
    port: 0,
    maxConnections: 25,
  });
  await socketServer.start();
  const conn = socketServer.getServerConn();
  const databaseUrl = `postgresql://postgres:postgres@${conn}/postgres?sslmode=disable`;
  process.env.DATABASE_URL = databaseUrl;

  await execAsync('npx prisma db push --skip-generate', {
    env: { ...process.env, DATABASE_URL: databaseUrl },
  });

  await connectDatabase(databaseUrl);
  await runSeed();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`Tripora API (PostgreSQL PGlite) listening on http://localhost:${env.PORT}`);
  });

  startInventoryHoldCleanupWorker();

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down local PostgreSQL preview...`);
    stopInventoryHoldCleanupWorker();
    server.close(async () => {
      await disconnectDatabase();
      await socketServer.stop();
      await pg.close();
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

startLocalPostgresServer().catch((err) => {
  logger.error('Failed to start local PGlite server', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
