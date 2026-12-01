import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getJson, getRedisClient, setJson, updateLeaderboardScore } from '@/lib/redis';
import { PublicProfile, RankTier, SavedDeckSlot } from '@/types/tcg';

export interface StoredUser extends Omit<PublicProfile, 'tier'> {
  passwordHash: string;
  salt: string;
  createdAt: number;
}

const SESSION_COOKIE = 'atelier_session';
const SECRET = process.env.AUTH_SECRET || 'atelier-dex-dev-secret-change-me';

export const AVATAR_OPTIONS = ['⚡', '🔥', '💧', '🌿', '🔮', '🐉', '👑', '🦊', '👻', '🛡️'];

export function getRankTier(elo: number): RankTier {
  if (elo >= 1600) return 'MASTER_BALL';
  if (elo >= 1350) return 'ULTRA_BALL';
  if (elo >= 1150) return 'GREAT_BALL';
  return 'POKE_BALL';
}

export const RANK_TIER_META: Record<
  RankTier,
  { label: string; badgeClass: string; minElo: number }
> = {
  POKE_BALL: {
    label: 'Poké Ball',
    badgeClass: 'bg-[#E3350D]/20 text-[#FF7A59] border-[#E3350D]/50',
    minElo: 0,
  },
  GREAT_BALL: {
    label: 'Great Ball',
    badgeClass: 'bg-[#2A75BB]/25 text-[#60B4FF] border-[#38BDF8]/50',
    minElo: 1150,
  },
  ULTRA_BALL: {
    label: 'Ultra Ball',
    badgeClass: 'bg-[#FFCB05]/20 text-[#FFCB05] border-[#FFCB05]/55',
    minElo: 1350,
  },
  MASTER_BALL: {
    label: 'Master Ball',
    badgeClass: 'bg-purple-600/25 text-purple-200 border-purple-400/60',
    minElo: 1600,
  },
};

export function hashPassword(password: string, salt?: string) {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const { hash } = hashPassword(password, salt);
  const hashBuf = Buffer.from(hash, 'hex');
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (hashBuf.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, storedBuf);
}

function signToken(username: string): string {
  const sig = crypto.createHmac('sha256', SECRET).update(username).digest('hex');
  return `${username}.${sig}`;
}

function verifyToken(token: string): string | null {
  const idx = token.lastIndexOf('.');
  if (idx === -1) return null;
  const username = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac('sha256', SECRET).update(username).digest('hex');
  if (sig.length !== expected.length) return null;
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? username : null;
}

function normalizeSavedDecks(user: StoredUser): SavedDeckSlot[] {
  if (Array.isArray(user.savedDecks) && user.savedDecks.length > 0) {
    return user.savedDecks;
  }
  if (Array.isArray(user.customDeck) && user.customDeck.length >= 4) {
    return [
      {
        id: 'slot-1',
        name: 'Custom Deck 1',
        pokemon: user.customDeck,
        updatedAt: user.createdAt || Date.now(),
      },
    ];
  }
  return [];
}

export function toPublicProfile(user: StoredUser): PublicProfile {
  const elo = typeof user.elo === 'number' ? user.elo : 1000;
  const savedDecks = normalizeSavedDecks(user);
  return {
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    elo,
    tier: getRankTier(elo),
    wins: user.wins || 0,
    losses: user.losses || 0,
    winStreak: user.winStreak || 0,
    bestStreak: user.bestStreak || 0,
    friends: user.friends || [],
    customDeck: savedDecks[0]?.pokemon || user.customDeck || [],
    savedDecks,
    matchHistory: user.matchHistory || [],
  };
}

export async function getUserByUsername(username: string): Promise<StoredUser | null> {
  return getJson<StoredUser>(`tcg-user:${username.toLowerCase().trim()}`);
}

export async function saveUser(user: StoredUser): Promise<void> {
  const cleanUsername = user.username.toLowerCase().trim();
  const key = `tcg-user:${cleanUsername}`;
  const elo = typeof user.elo === 'number' ? user.elo : 1000;
  user.elo = elo;

  const redis = await getRedisClient();
  await Promise.all([
    setJson(key, user),
    updateLeaderboardScore(cleanUsername, elo),
  ]);
  await redis.persist(key);
}

export async function setSessionCookie(username: string) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, signToken(username.toLowerCase()), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE);
}

export async function getCurrentUser(): Promise<StoredUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const username = verifyToken(token);
  if (!username) return null;
  return getUserByUsername(username);
}

function calculateEloDelta(winnerElo: number, loserElo: number, kFactor = 32): number {
  const expectedWinner = 1 / (1 + Math.pow(10, (loserElo - winnerElo) / 400));
  return Math.max(8, Math.round(kFactor * (1 - expectedWinner)));
}

export async function recordMatchResult(
  winnerUsername?: string,
  winnerName = 'Opponent',
  loserUsername?: string,
  loserName = 'Opponent',
  isBotMatch = false
) {
  const now = Date.now();
  const winner = winnerUsername ? await getUserByUsername(winnerUsername) : null;
  const loser = loserUsername ? await getUserByUsername(loserUsername) : null;

  const winnerBaseElo = winner?.elo ?? 1000;
  const loserBaseElo = loser?.elo ?? 1000;
  const kFactor = isBotMatch ? 14 : 32;
  const delta = calculateEloDelta(winnerBaseElo, loserBaseElo, kFactor);

  if (winner) {
    winner.elo = winnerBaseElo + delta;
    winner.wins = (winner.wins || 0) + 1;
    winner.winStreak = (winner.winStreak || 0) + 1;
    winner.bestStreak = Math.max(winner.bestStreak || 0, winner.winStreak);
    winner.matchHistory = [
      {
        id: crypto.randomUUID(),
        opponentName: loserName,
        result: 'WIN' as const,
        eloDelta: delta,
        timestamp: now,
      },
      ...(winner.matchHistory || []),
    ].slice(0, 20);
    await saveUser(winner);
  }

  if (loser) {
    const lossDrop = isBotMatch ? Math.floor(delta * 0.6) : delta;
    loser.elo = Math.max(600, loserBaseElo - lossDrop);
    loser.losses = (loser.losses || 0) + 1;
    loser.winStreak = 0;
    loser.matchHistory = [
      {
        id: crypto.randomUUID(),
        opponentName: winnerName,
        result: 'LOSS' as const,
        eloDelta: -lossDrop,
        timestamp: now,
      },
      ...(loser.matchHistory || []),
    ].slice(0, 20);
    await saveUser(loser);
  }
}