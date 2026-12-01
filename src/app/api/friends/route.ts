import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, getUserByUsername, saveUser, toPublicProfile } from '@/lib/auth';

export async function GET() {
  try {
    const me = await getCurrentUser();
    if (!me) return NextResponse.json({ friends: [] });

    const friendUsernames = me.friends || [];
    const hydrated = await Promise.all(
      friendUsernames.map(async (uname) => {
        const u = await getUserByUsername(uname);
        return u ? toPublicProfile(u) : null;
      })
    );

    return NextResponse.json({ friends: hydrated.filter(Boolean) });
  } catch (error) {
    console.error('GET /api/friends error:', error);
    return NextResponse.json({ friends: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const me = await getCurrentUser();
    if (!me) {
      return NextResponse.json({ message: 'Log in to manage friends.' }, { status: 401 });
    }

    const body = await req.json();
    const action = body.action;
    const targetUsername = String(body.username || '')
      .toLowerCase()
      .trim()
      .replace(/^@/, '');

    if (!targetUsername) {
      return NextResponse.json({ message: 'Enter a trainer username.' }, { status: 400 });
    }

    if (targetUsername === me.username) {
      return NextResponse.json({ message: 'You cannot add yourself.' }, { status: 400 });
    }

    me.friends = me.friends || [];

    if (action === 'add') {
      const target = await getUserByUsername(targetUsername);
      if (!target) {
        return NextResponse.json({ message: `Trainer "@${targetUsername}" not found.` }, { status: 404 });
      }
      if (!me.friends.includes(target.username)) {
        me.friends.push(target.username);
        await saveUser(me);
      }
      // Also add back mutually so both trainers see each other
      target.friends = target.friends || [];
      if (!target.friends.includes(me.username)) {
        target.friends.push(me.username);
        await saveUser(target);
      }
    } else if (action === 'remove') {
      me.friends = me.friends.filter((f) => f !== targetUsername);
      await saveUser(me);
    }

    const hydrated = await Promise.all(
      me.friends.map(async (u) => {
        const found = await getUserByUsername(u);
        return found ? toPublicProfile(found) : null;
      })
    );

    return NextResponse.json({
      user: toPublicProfile(me),
      friends: hydrated.filter(Boolean),
    });
  } catch (error) {
    console.error('POST /api/friends error:', error);
    return NextResponse.json({ message: 'Friend request failed.' }, { status: 500 });
  }
}