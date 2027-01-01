import { PrismaClient } from '@prisma/client';

const databaseUrl = process.env.DATABASE_URL || '';
const connectedUrl = databaseUrl.includes('connection_limit')
  ? databaseUrl
  : `${databaseUrl}${databaseUrl.includes('?') ? '&' : '?'}connection_limit=10`;

export const prisma = new PrismaClient({
  datasources: databaseUrl ? { db: { url: connectedUrl } } : undefined,
  log: process.env.NODE_ENV === 'development' ? ['query', 'error'] : ['error'],
});

process.on('beforeExit', async () => { await prisma.$disconnect(); });
