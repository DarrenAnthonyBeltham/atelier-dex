import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  getCurrentUser,
  getUserByUsername,
  hashPassword,
  saveUser,
  setSessionCookie,
  toPublicProfile,
  verifyPassword,
} from '@/lib/auth';
import { getRedisClient } from '@/lib/redis';

const LOGIN_USER_MAX = 5;
const LOGIN_IP_MAX = 15;
const LOGIN_WINDOW_SEC = 15 * 60;
const REGISTER_IP_MAX = 5;
const REGISTER_WINDOW_SEC = 60 * 60;
const DUMMY_SALT = '00112233445566778899aabbccddeeff';

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

async function checkLimit(key: string, max: number): Promise<{ blocked: boolean; retryMin: number }> {
  const redis = await getRedisClient();
  const count = Number((await redis.get(key)) || 0);
  if (count >= max) {
    const ttl = await redis.ttl(key);
    const retryMin = Math.max(1, Math.ceil((ttl > 0 ? ttl : LOGIN_WINDOW_SEC) / 60));
    return { blocked: true, retryMin };
  }
  return { blocked: false, retryMin: 0 };
}

async function bumpLimit(key: string, windowSec: number): Promise<number> {
  const redis = await getRedisClient();
  const count = await redis.incr(key);
  if (count === 1) {
    await redis.expire(key, windowSec);
  }
  return count;
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    return NextResponse.json({ user: user ? toPublicProfile(user) : null });
  } catch (error) {
    console.error('Auth GET error:', error);
    return NextResponse.json({ user: null });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action } = body;
    const ip = getClientIp(req);

    if (action === 'logout') {
      await clearSessionCookie();
      return NextResponse.json({ user: null });
    }

    if (action === 'register') {
      const regIpKey = `tcg-rl:reg:ip:${ip}`;
      const regCheck = await checkLimit(regIpKey, REGISTER_IP_MAX);
      if (regCheck.blocked) {
        return NextResponse.json(
          { message: `Too many accounts created recently. Try again in ${regCheck.retryMin} minute(s).` },
          { status: 429 }
        );
      }

      const username = String(body.username || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_]/g, '')
        .slice(0, 20);
      const password = String(body.password || '');
      const displayName = String(body.displayName || username).trim().slice(0, 20);
      const avatar = String(body.avatar || '⚡');

      if (username.length < 3) {
        return NextResponse.json(
          { message: 'Username must be 3–20 characters (letters, numbers, underscore).' },
          { status: 400 }
        );
      }
      if (password.length < 8 || password.length > 128) {
        return NextResponse.json(
          { message: 'Password must be between 8 and 128 characters.' },
          { status: 400 }
        );
      }

      const existing = await getUserByUsername(username);
      if (existing) {
        return NextResponse.json({ message: 'Username is already taken.' }, { status: 409 });
      }

      const { hash, salt } = hashPassword(password);
      const newUser = {
        username,
        displayName: displayName || username,
        avatar,
        elo: 1000,
        wins: 0,
        losses: 0,
        winStreak: 0,
        bestStreak: 0,
        friends: [],
        customDeck: [],
        savedDecks: [],
        matchHistory: [],
        passwordHash: hash,
        salt,
        createdAt: Date.now(),
      };

      await saveUser(newUser);
      await bumpLimit(regIpKey, REGISTER_WINDOW_SEC);
      await setSessionCookie(username);
      return NextResponse.json({ user: toPublicProfile(newUser) });
    }

    if (action === 'login') {
      const username = String(body.username || '').toLowerCase().trim();
      const password = String(body.password || '');

      if (!username || password.length === 0 || password.length > 128) {
        return NextResponse.json({ message: 'Invalid username or password.' }, { status: 401 });
      }

      const userLimitKey = `tcg-rl:login:user:${username}`;
      const ipLimitKey = `tcg-rl:login:ip:${ip}`;

      const [userCheck, ipCheck] = await Promise.all([
        checkLimit(userLimitKey, LOGIN_USER_MAX),
        checkLimit(ipLimitKey, LOGIN_IP_MAX),
      ]);

      if (userCheck.blocked || ipCheck.blocked) {
        const wait = Math.max(userCheck.retryMin, ipCheck.retryMin);
        return NextResponse.json(
          { message: `Too many failed login attempts. Try again in ${wait} minute(s).` },
          { status: 429 }
        );
      }

      const user = await getUserByUsername(username);

      if (!user) {
        hashPassword(password, DUMMY_SALT);
        await Promise.all([
          bumpLimit(userLimitKey, LOGIN_WINDOW_SEC),
          bumpLimit(ipLimitKey, LOGIN_WINDOW_SEC),
        ]);
        return NextResponse.json({ message: 'Invalid username or password.' }, { status: 401 });
      }

      const isValid = verifyPassword(password, user.passwordHash, user.salt);
      if (!isValid) {
        const [attempts] = await Promise.all([
          bumpLimit(userLimitKey, LOGIN_WINDOW_SEC),
          bumpLimit(ipLimitKey, LOGIN_WINDOW_SEC),
        ]);
        const remaining = Math.max(0, LOGIN_USER_MAX - attempts);
        const message =
          remaining === 0
            ? 'Account temporarily locked for 15 minutes after 5 failed attempts.'
            : `Invalid username or password. (${remaining} attempt${remaining === 1 ? '' : 's'} left)`;
        return NextResponse.json({ message }, { status: remaining === 0 ? 429 : 401 });
      }

      const redis = await getRedisClient();
      await redis.del(userLimitKey);
      await setSessionCookie(user.username);
      return NextResponse.json({ user: toPublicProfile(user) });
    }

    if (action === 'updateProfile') {
      const user = await getCurrentUser();
      if (!user) {
        return NextResponse.json({ message: 'Please log in first.' }, { status: 401 });
      }
      const nextName = String(body.displayName || '').trim().slice(0, 20);
      if (nextName.length >= 2) user.displayName = nextName;
      if (body.avatar) user.avatar = String(body.avatar);

      await saveUser(user);
      return NextResponse.json({ user: toPublicProfile(user) });
    }

    return NextResponse.json({ message: 'Unknown auth action' }, { status: 400 });
  } catch (error) {
    console.error('Auth POST error:', error);
    return NextResponse.json({ message: 'Authentication server error' }, { status: 500 });
  }
}