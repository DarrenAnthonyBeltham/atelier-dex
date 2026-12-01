import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { getCurrentUser, saveUser, toPublicProfile } from '@/lib/auth';
import { SavedDeckSlot } from '@/types/tcg';

const MAX_SLOTS = 5;

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ savedDecks: [] });
    return NextResponse.json({ savedDecks: toPublicProfile(user).savedDecks });
  } catch {
    return NextResponse.json({ savedDecks: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ message: 'Log in to save decks to your account.' }, { status: 401 });
    }

    const body = await req.json();
    const action = String(body.action || 'save');
    const existing: SavedDeckSlot[] = Array.isArray(user.savedDecks) ? [...user.savedDecks] : [];

    if (action === 'delete') {
      const slotId = String(body.slotId || '');
      user.savedDecks = existing.filter((d) => d.id !== slotId);
      user.customDeck = user.savedDecks[0]?.pokemon || [];
      await saveUser(user);
      return NextResponse.json({ user: toPublicProfile(user) });
    }

    const pokemon: string[] = Array.isArray(body.pokemon)
      ? body.pokemon.map((p: unknown) => String(p).trim()).filter(Boolean).slice(0, 8)
      : [];

    if (pokemon.length < 4) {
      return NextResponse.json({ message: 'Pick at least 4 Pokémon for your deck.' }, { status: 400 });
    }

    const slotId = String(body.slotId || '').trim() || `slot-${crypto.randomUUID().slice(0, 6)}`;
    const deckName =
      String(body.name || '').trim().slice(0, 24) || `Custom Deck ${existing.length + 1}`;

    const idx = existing.findIndex((s) => s.id === slotId);
    const slotData: SavedDeckSlot = {
      id: slotId,
      name: deckName,
      pokemon,
      updatedAt: Date.now(),
    };

    if (idx !== -1) {
      existing[idx] = slotData;
    } else {
      if (existing.length >= MAX_SLOTS) {
        return NextResponse.json(
          { message: `Maximum ${MAX_SLOTS} saved deck slots reached. Delete or overwrite a slot.` },
          { status: 400 }
        );
      }
      existing.unshift(slotData);
    }

    user.savedDecks = existing;
    user.customDeck = existing[0]?.pokemon || pokemon;
    await saveUser(user);

    return NextResponse.json({ user: toPublicProfile(user), savedSlot: slotData });
  } catch (error) {
    console.error('POST /api/deck error:', error);
    return NextResponse.json({ message: 'Could not save deck.' }, { status: 500 });
  }
}