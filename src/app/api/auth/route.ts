import { NextRequest, NextResponse } from 'next/server';
import {
  clearSessionCookie,
  getCurrentUser,
  getUserByUsername,
  hashPassword,
  saveUser,
  setSessionCookie,
  toPublicProfile,
} from '@/lib/auth';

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

    if (action === 'logout') {
      await clearSessionCookie();
      return NextResponse.json({ user: null });
    }

    if (action === 'register') {
      const username = String(body.username || '')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_]/g, '');
      const password = String(body.password || '');
      const displayName = String(body.displayName || username).trim().slice(0, 20);
      const avatar = String(body.avatar || '⚡');

      if (username.length < 3) {
        return NextResponse.json(
          { message: 'Username must be at least 3 characters (letters/numbers).' },
          { status: 400 }
        );
      }
      if (password.length < 4) {
        return NextResponse.json(
          { message: 'Password must be at least 4 characters.' },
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
      await setSessionCookie(username);
      return NextResponse.json({ user: toPublicProfile(newUser) });
    }

    if (action === 'login') {
      const username = String(body.username || '').toLowerCase().trim();
      const password = String(body.password || '');
      const user = await getUserByUsername(username);

      if (!user) {
        return NextResponse.json({ message: 'Invalid username or password.' }, { status: 401 });
      }

      const { hash } = hashPassword(password, user.salt);
      if (hash !== user.passwordHash) {
        return NextResponse.json({ message: 'Invalid username or password.' }, { status: 401 });
      }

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