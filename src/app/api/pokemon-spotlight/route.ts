import { NextRequest, NextResponse } from 'next/server';
import { getCardData } from '@/lib/tcgData';
import { resolveCardElement } from '@/lib/elements';
import { PokemonSpotlightData } from '@/types/tcg';

const SPOTLIGHT_ROSTER = [
  'charizard',
  'mewtwo',
  'rayquaza',
  'lugia',
  'gengar',
  'lucario',
  'greninja',
  'umbreon',
  'garchomp',
  'dragonite',
  'gardevoir',
  'gyarados',
  'tyranitar',
  'metagross',
  'blaziken',
  'scizor',
  'volcarona',
  'giratina',
  'kyogre',
  'groudon',
  'alakazam',
  'arcanine',
  'pikachu',
  'espeon',
  'darkrai',
];

export async function GET(req: NextRequest) {
  try {
    const exclude = (req.nextUrl.searchParams.get('exclude') || '').toLowerCase();
    const candidates = SPOTLIGHT_ROSTER.filter((p) => p !== exclude);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)] || 'charizard';

    const [pokeRes, speciesRes, tcgCard] = await Promise.all([
      fetch(`https://pokeapi.co/api/v2/pokemon/${chosen}`, { next: { revalidate: 86400 } }),
      fetch(`https://pokeapi.co/api/v2/pokemon-species/${chosen}`, { next: { revalidate: 86400 } }),
      getCardData(chosen).catch(() => null),
    ]);

    if (!pokeRes.ok) {
      return NextResponse.json({ message: 'Failed to load Pokémon spotlight' }, { status: 502 });
    }

    const poke = await pokeRes.json();
    const species = speciesRes.ok ? await speciesRes.json() : null;

    const englishEntry = species?.flavor_text_entries?.find(
      (e: { language?: { name?: string } }) => e.language?.name === 'en'
    );
    const englishGenus = species?.genera?.find(
      (g: { language?: { name?: string } }) => g.language?.name === 'en'
    );

    const lore = englishEntry?.flavor_text
      ? String(englishEntry.flavor_text).replace(/[\n\f\r]+/g, ' ')
      : 'A formidable Pokémon renowned by League Trainers across the region.';

    const statMap: Record<string, number> = {};
    for (const s of poke.stats || []) {
      statMap[s.stat.name] = s.base_stat;
    }

    const artwork =
      poke.sprites?.other?.['official-artwork']?.front_default ||
      poke.sprites?.front_default ||
      tcgCard?.images.large ||
      '';

    const element = tcgCard ? resolveCardElement(tcgCard) : 'Fire';

    const payload: PokemonSpotlightData = {
      pokedexId: poke.id,
      name: poke.name,
      genus: englishGenus?.genus || 'League Pokémon',
      lore,
      heightMeters: (poke.height / 10).toFixed(1),
      weightKg: (poke.weight / 10).toFixed(1),
      artwork,
      element,
      stats: {
        hp: statMap.hp || 80,
        attack: statMap.attack || 90,
        defense: statMap.defense || 80,
        speed: statMap.speed || 85,
      },
      card: {
        id: tcgCard?.id || chosen,
        name: tcgCard?.name || poke.name,
        image: tcgCard?.images.large || tcgCard?.images.small || artwork,
        illustrator: tcgCard?.illustrator || 'Official Pokémon TCG',
        setName: tcgCard?.setName || 'Featured Series',
        rarity: tcgCard?.rarity || 'Holo Rare',
        hp: tcgCard?.hp || String(statMap.hp || 90),
      },
    };

    return NextResponse.json({ spotlight: payload });
  } catch (error) {
    console.error('GET /api/pokemon-spotlight error:', error);
    return NextResponse.json({ message: 'Spotlight unavailable' }, { status: 500 });
  }
}