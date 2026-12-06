import mongoose, { ClientSession } from 'mongoose';
import { env } from './env';
import { logger } from '../utils/logger';

let transactionsSupported = false;

export async function connectDatabase(uri?: string): Promise<void> {
  const targetUri = uri ?? env.MONGODB_URI;
  await mongoose.connect(targetUri);
  transactionsSupported = await detectTransactionSupport();
  logger.info('Connected to MongoDB', {
    db: mongoose.connection.name,
    transactionsSupported,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  transactionsSupported = false;
}

export function isTransactionsSupported(): boolean {
  return transactionsSupported;
}

async function detectTransactionSupport(): Promise<boolean> {
  try {
    const db = mongoose.connection.db;
    if (!db) return false;
    const hello = await db.admin().command({ hello: 1 });
    return Boolean(hello.setName || hello.msg === 'isdbgrid');
  } catch {
    return false;
  }
}

export function setTransactionsSupportedForTest(supported: boolean): void {
  transactionsSupported = supported;
}

/**
 * Executes an operation inside a MongoDB ACID transaction when supported by the
 * connected replica set / sharded cluster. When running on a standalone server,
 * executes without a session and relies on atomic conditional updates + caller
 * compensation handlers so no partial state is committed silently.
 */
export async function withOptionalTransaction<T>(
  operation: (session: ClientSession | null) => Promise<T>
): Promise<T> {
  if (!transactionsSupported) {
    return operation(null);
  }

  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
