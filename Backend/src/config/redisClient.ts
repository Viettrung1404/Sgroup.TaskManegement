import { createClient } from 'redis';
import * as dotenv from 'dotenv';

dotenv.config();

const rawRedisUrl = process.env.REDIS_URL?.trim() || 'redis://localhost:6379';
const redisUsername = process.env.REDIS_USERNAME?.trim();
const redisPassword = process.env.REDIS_PASSWORD?.trim();
const redisUrl = rawRedisUrl;

const redisTlsEnabled = redisUrl.startsWith('rediss://');
const redisTlsByEnv = process.env.REDIS_TLS?.trim().toLowerCase();

if (redisTlsByEnv === 'true' || redisTlsByEnv === 'false') {
  const envTlsEnabled = redisTlsByEnv === 'true';
  if (envTlsEnabled !== redisTlsEnabled) {
    console.warn(
      'REDIS_TLS does not match REDIS_URL protocol. REDIS_URL protocol will be used.'
    );
  }
}

const socketOptions = {
  connectTimeout: 10000,
  reconnectStrategy(retries: number) {
    return Math.min(retries * 100, 3000);
  },
  ...(redisTlsEnabled ? { tls: true } : {}),
};

export const redisClient = createClient({
  url: redisUrl,
  username: redisUsername || undefined,
  password: redisPassword || undefined,
  socket: socketOptions as any,
});

let connectPromise: Promise<unknown> | null = null;

export async function connectRedis(): Promise<void> {
  if (redisClient.isOpen) {
    return;
  }

  if (!connectPromise) {
    connectPromise = redisClient.connect().catch((error) => {
      connectPromise = null;
      throw error;
    });
  }

  await connectPromise;
}

redisClient.on('error', (err) => {
  console.error('Redis error:', err);
});

redisClient.on('connect', () => {
  console.log('Redis connected');
});

void connectRedis().catch((error) => {
  console.error('Redis initial connection failed:', error);
});
