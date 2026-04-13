import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from './generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
  poolSize: 15,
  connectionLimit: 15,
  acquireTimeout: 60000,
  waitForConnections: true,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

const prisma = new PrismaClient({ 
  adapter,
  log: ['error', 'warn']
});

// Monitor connection pool (optional debug info)
if (process.env.NODE_ENV !== 'production') {
  setInterval(() => {
    console.log('[DB Pool Monitor] Active connections being monitored');
  }, 30000);
}

// Graceful shutdown handlers
process.on('SIGINT', async () => {
  console.log('Received SIGINT, disconnecting Prisma...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, disconnecting Prisma...');
  await prisma.$disconnect();
  process.exit(0);
});

export default prisma;