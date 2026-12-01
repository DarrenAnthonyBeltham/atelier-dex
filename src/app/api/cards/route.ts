import { NextRequest, NextResponse } from 'next/server';
import { getCardData, searchCards } from '@/lib/tcgData';
import { TcgCard } from '@/types/tcg';

const FEATURED_FALLBACK: TcgCard[] = [
  {
    id: 'base1-10',
    name: 'Mewtwo',
    hp: '60',
    types: ['Psychic'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/10/low.webp',
      large: 'https://assets.tcgdex.net/en/base/base1/10/high.webp',
    },
    attacks: [{ name: 'Psychic', cost: ['Psychic', 'Colorless'], convertedEnergyCost: 2, damage: '30', text: '' }],
  },
  {
    id: 'base1-4',
    name: 'Charizard',
    hp: '120',
    types: ['Fire'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/4/low.webp',
      large: 'https://assets.tcgdex.net/en/base/base1/4/high.webp',
    },
    attacks: [{ name: 'Fire Spin', cost: ['Fire', 'Fire', 'Fire'], convertedEnergyCost: 3, damage: '100', text: '' }],
  },
  {
    id: 'base1-2',
    name: 'Blastoise',
    hp: '100',
    types: ['Water'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/2/low.webp',
      large: 'https://assets.tcgdex.net/en/base/base1/2/high.webp',
    },
    attacks: [{ name: 'Hydro Pump', cost: ['Water', 'Water', 'Water'], convertedEnergyCost: 3, damage: '60', text: '' }],
  },
];

export async function GET(req: NextRequest) {
  try {
    const search = req.nextUrl.searchParams.get('search');
    if (search) {
      const cards = await searchCards(search, 12);
      return NextResponse.json({ cards });
    }

    const namesParam = req.nextUrl.searchParams.get('names');
    if (!namesParam) {
      return NextResponse.json({ cards: FEATURED_FALLBACK });
    }

    const names = namesParam
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean)
      .slice(0, 12);

    const results = await Promise.all(names.map((name) => getCardData(name).catch(() => null)));
    const cards = results.filter((c): c is TcgCard => Boolean(c));

    return NextResponse.json({ cards: cards.length > 0 ? cards : FEATURED_FALLBACK });
  } catch (error) {
    console.error('GET /api/cards error:', error);
    return NextResponse.json({ cards: FEATURED_FALLBACK });
  }
}