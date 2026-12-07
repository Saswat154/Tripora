import { Prisma, PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

let prismaInstance: PrismaClient | null = null;

export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    prismaInstance = new PrismaClient({
      datasourceUrl: process.env.DATABASE_URL,
    });
  }
  return prismaInstance;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = getPrisma();
    const val = client[prop as keyof PrismaClient];
    return typeof val === 'function' ? val.bind(client) : val;
  },
});

export type DbClient = PrismaClient | Prisma.TransactionClient;

export async function connectDatabase(url?: string): Promise<void> {
  if (url) {
    process.env.DATABASE_URL = url;
    if (prismaInstance) {
      await prismaInstance.$disconnect();
      prismaInstance = null;
    }
  }
  const client = getPrisma();
  await client.$connect();
  logger.info('Connected to PostgreSQL via Prisma');
}

export async function disconnectDatabase(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}

export async function withTransaction<T>(
  operation: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  return getPrisma().$transaction(async (tx) => operation(tx), {
    maxWait: 10000,
    timeout: 20000,
  });
}
