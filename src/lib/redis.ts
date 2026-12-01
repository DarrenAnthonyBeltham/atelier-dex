import { createClient } from 'redis';
import { GameState } from '@/types/tcg';

const createRedis = (url: string) => createClient({ url });
type RedisClient = ReturnType<typeof createRedis>;

const globalForRedis = globalThis as unknown as {
  redisClient?: RedisClient;
};

export async function getRedisClient(): Promise<RedisClient> {
  const url = process.env.REDIS_URL || process.env.STORAGE_URL;
  if (!url) {
    throw new Error('Missing REDIS_URL or STORAGE_URL environment variable.');
  }

  if (!globalForRedis.redisClient) {
    const client = createRedis(url);
    client.on('error', (err) => console.error('Redis Client Error:', err));
    globalForRedis.redisClient = client;
  }

  if (!globalForRedis.redisClient.isOpen) {
    await globalForRedis.redisClient.connect();
  }

  return globalForRedis.redisClient;
}

export async function getJson<T>(key: string): Promise<T | null> {
  const redis = await getRedisClient();
  const raw = await redis.get(key);
  return typeof raw === 'string' ? (JSON.parse(raw) as T) : null;
}

export async function setJson<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
  const redis = await getRedisClient();
  const payload = JSON.stringify(value);
  if (ttlSeconds) {
    await redis.set(key, payload, { EX: ttlSeconds });
  } else {
    await redis.set(key, payload);
  }
}

export async function getGame(key: string): Promise<GameState | null> {
  return getJson<GameState>(key);
}

export async function saveGame(key: string, state: GameState): Promise<void> {
  await setJson(key, state, 60 * 60 * 12);
}