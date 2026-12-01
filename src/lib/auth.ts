import crypto from 'crypto';
import { cookies } from 'next/headers';
import { getJson, setJson } from '@/lib/redis';
import { PublicProfile } from '@/types/tcg';

export interface StoredUser extends PublicProfile {
  passwordHash: string;
  salt: string;
  createdAt: number;
}

const SESSION_COOKIE = 'atelier_session';
const SECRET = process.env.AUTH_SECRET || 'atelier-dex-dev-secret-change-me';

export const AVATAR_OPTIONS = ['⚡', '🔥', '💧', '🌿', '🔮', '🐉', '👑', '🦊', '👻', '🛡️'];

export function hashPassword(password: string, salt?: string) {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { hash, salt: usedSalt };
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

export function toPublicProfile(user: StoredUser): PublicProfile {
  return {
    username: user.username,
    displayName: user.displayName,
    avatar: user.avatar,
    wins: user.wins || 0,
    losses: user.losses || 0,
    winStreak: user.winStreak || 0,
    bestStreak: user.bestStreak || 0,
    friends: user.friends || [],
    customDeck: user.customDeck || [],
    matchHistory: user.matchHistory || [],
  };
}

export async function getUserByUsername(username: string): Promise<StoredUser | null> {
  return getJson<StoredUser>(`tcg-user:${username.toLowerCase().trim()}`);
}

export async function saveUser(user: StoredUser): Promise<void> {
  await setJson(`tcg-user:${user.username.toLowerCase().trim()}`, user);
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

export async function recordMatchResult(
  winnerUsername?: string,
  winnerName = 'Opponent',
  loserUsername?: string,
  loserName = 'Opponent'
) {
  const now = Date.now();

  if (winnerUsername) {
    const winner = await getUserByUsername(winnerUsername);
    if (winner) {
      winner.wins = (winner.wins || 0) + 1;
      winner.winStreak = (winner.winStreak || 0) + 1;
      winner.bestStreak = Math.max(winner.bestStreak || 0, winner.winStreak);
      winner.matchHistory = [
        {
          id: crypto.randomUUID(),
          opponentName: loserName,
          result: 'WIN' as const,
          timestamp: now,
        },
        ...(winner.matchHistory || []),
      ].slice(0, 15);
      await saveUser(winner);
    }
  }

  if (loserUsername) {
    const loser = await getUserByUsername(loserUsername);
    if (loser) {
      loser.losses = (loser.losses || 0) + 1;
      loser.winStreak = 0;
      loser.matchHistory = [
        {
          id: crypto.randomUUID(),
          opponentName: winnerName,
          result: 'LOSS' as const,
          timestamp: now,
        },
        ...(loser.matchHistory || []),
      ].slice(0, 15);
      await saveUser(loser);
    }
  }
}