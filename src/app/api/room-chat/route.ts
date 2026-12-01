import { NextRequest, NextResponse } from 'next/server';
import Pusher from 'pusher';
import crypto from 'crypto';
import { getJson, setJson } from '@/lib/redis';
import { ChatMessage } from '@/types/tcg';

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID!,
  key: process.env.PUSHER_KEY!,
  secret: process.env.PUSHER_SECRET!,
  cluster: process.env.PUSHER_CLUSTER!,
  useTLS: true,
});

export async function GET(req: NextRequest) {
  const roomId = req.nextUrl.searchParams.get('roomId')?.trim().toUpperCase();
  if (!roomId) return NextResponse.json({ messages: [] });
  const messages = (await getJson<ChatMessage[]>(`tcg-chat:${roomId}`)) || [];
  return NextResponse.json({ messages });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const roomId = String(body.roomId || '').trim().toUpperCase();
    const text = String(body.text || '').trim().slice(0, 180);
    if (!roomId || !text) {
      return NextResponse.json({ message: 'Invalid chat message' }, { status: 400 });
    }

    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      senderName: String(body.senderName || 'Trainer').slice(0, 24),
      senderAvatar: String(body.senderAvatar || '⚡'),
      seat: body.seat,
      text,
      timestamp: Date.now(),
    };

    const key = `tcg-chat:${roomId}`;
    const existing = (await getJson<ChatMessage[]>(key)) || [];
    const updated = [...existing, msg].slice(-50);
    await setJson(key, updated, 60 * 60 * 12);

    try {
      await pusher.trigger(`room-${roomId}`, 'chat-message', msg);
    } catch (err) {
      console.error('Pusher chat error:', err);
    }

    return NextResponse.json({ message: msg });
  } catch (error) {
    console.error('Room chat POST error:', error);
    return NextResponse.json({ message: 'Chat failed' }, { status: 500 });
  }
}