import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser, saveUser, toPublicProfile } from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: 'Log in to save decks to your account.' }, { status: 401 });
    }

    const body = await req.json();
    const pokemon: string[] = Array.isArray(body.pokemon)
      ? body.pokemon.map((p: unknown) => String(p).trim()).filter(Boolean).slice(0, 8)
      : [];

    if (pokemon.length < 4) {
      return NextResponse.json({ message: 'Pick at least 4 Pokémon for your deck.' }, { status: 400 });
    }

    user.customDeck = pokemon;
    await saveUser(user);
    return NextResponse.json({ user: toPublicProfile(user) });
  } catch (error) {
    console.error('POST /api/deck error:', error);
    return NextResponse.json({ message: 'Could not save deck.' }, { status: 500 });
  }
}