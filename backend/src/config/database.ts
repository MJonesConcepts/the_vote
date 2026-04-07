import { PrismaClient } from '@prisma/client';
import config from '../config/index.js';

declare global {
  var prisma: PrismaClient | undefined;
}

export const prisma = global.prisma || new PrismaClient({
  log: config.nodeEnv === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
});

if (config.nodeEnv !== 'production') {
  global.prisma = prisma;
}

export default prisma;
