import { createClient } from 'redis';
import { GameState } from '@/types/tcg';

const ACTIVE_ROOMS_KEY = 'tcg-active-rooms';
const LEADERBOARD_KEY = 'tcg-leaderboard';

const createRedis = (url: string) =>
  createClient({
    url,
    pingInterval: 30000,
    socket: {
      keepAlive: true,
      connectTimeout: 10000,
      reconnectStrategy: (retries) => Math.min(retries * 100, 3000),
    },
  });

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
    client.on('error', (err) => {
      if ((err as NodeJS.ErrnoException)?.code !== 'ETIMEDOUT') {
        console.error('Redis Client Error:', err);
      }
    });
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

export async function roomExists(roomId: string): Promise<boolean> {
  const redis = await getRedisClient();
  const count = await redis.exists(`tcg-room:${roomId}`);
  return count > 0;
}

export async function registerActiveRoom(roomId: string): Promise<void> {
  const redis = await getRedisClient();
  await redis.sAdd(ACTIVE_ROOMS_KEY, roomId);
}

export async function removeActiveRoom(roomId: string): Promise<void> {
  const redis = await getRedisClient();
  await redis.sRem(ACTIVE_ROOMS_KEY, roomId);
}

export async function deleteRoom(roomId: string): Promise<void> {
  const redis = await getRedisClient();
  await Promise.all([
    redis.del(`tcg-room:${roomId}`),
    redis.del(`tcg-chat:${roomId}`),
    redis.sRem(ACTIVE_ROOMS_KEY, roomId),
  ]);
}

export async function getActiveRoomIds(): Promise<string[]> {
  const redis = await getRedisClient();
  return redis.sMembers(ACTIVE_ROOMS_KEY);
}

export async function updateLeaderboardScore(username: string, elo: number): Promise<void> {
  const redis = await getRedisClient();
  await redis.zAdd(LEADERBOARD_KEY, { score: elo, value: username.toLowerCase().trim() });
}

export async function getTopLeaderboardScores(
  limit = 50
): Promise<{ value: string; score: number }[]> {
  const redis = await getRedisClient();
  return redis.zRangeWithScores(LEADERBOARD_KEY, 0, limit - 1, { REV: true });
}

export async function getUserLeaderboardRank(username: string): Promise<number | null> {
  const redis = await getRedisClient();
  const rank = await redis.zRevRank(LEADERBOARD_KEY, username.toLowerCase().trim());
  return rank === null ? null : rank + 1;
}

export async function getGame(key: string): Promise<GameState | null> {
  return getJson<GameState>(key);
}

export async function saveGame(key: string, state: GameState): Promise<void> {
  await setJson(key, state, 60 * 60 * 12);
}