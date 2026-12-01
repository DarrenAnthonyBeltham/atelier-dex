import { TcgCard } from '@/types/tcg';

const TCGDEX_BASE_URL = 'https://api.tcgdex.net/v2/en';

const TCG_NAME_OVERRIDES: Record<string, string> = {
  'calyrex-shadow': 'Shadow Rider Calyrex',
  'marowak-alola': 'Alolan Marowak',
  'indeedee-female': 'Indeedee',
};

const cardCache = new Map<string, TcgCard>();
const trainerArtCache = new Map<
  string,
  { small: string; large: string; setName?: string; illustrator?: string; rarity?: string }
>();

interface TcgDexBrief {
  id: string;
  name: string;
  image?: string;
}

interface TcgDexDetail {
  id: string;
  localId?: string;
  name: string;
  category?: string;
  image?: string;
  hp?: number;
  stage?: string;
  evolveFrom?: string;
  dexId?: number[];
  regulationMark?: string;
  rarity?: string;
  illustrator?: string;
  retreat?: number;
  description?: string;
  set?: {
    name?: string;
    cardCount?: {
      official?: number;
      total?: number;
    };
  };
  types?: string[];
  abilities?: {
    name: string;
    type?: string;
    effect?: string;
  }[];
  attacks?: {
    name: string;
    cost?: string[];
    damage?: string | number;
    effect?: string;
  }[];
  weaknesses?: {
    type: string;
    value?: string;
  }[];
  resistances?: {
    type: string;
    value?: string;
  }[];
}

function normalizeName(rawName: string): string {
  const key = rawName.toLowerCase().trim();
  if (TCG_NAME_OVERRIDES[key]) return TCG_NAME_OVERRIDES[key];
  return key.replace(/-/g, ' ');
}

function mapDetailToCard(detail: TcgDexDetail): TcgCard {
  return {
    id: detail.id,
    localId: detail.localId,
    setTotal: detail.set?.cardCount?.official || detail.set?.cardCount?.total,
    regulationMark: detail.regulationMark,
    name: detail.name,
    cardKind: 'POKEMON',
    hp: String(detail.hp || 70),
    stage: detail.stage || 'Basic',
    evolvesFrom: detail.evolveFrom,
    dexId: detail.dexId,
    rarity: detail.rarity || 'Rare',
    setName: detail.set?.name || 'Atelier Series',
    illustrator: detail.illustrator || 'Pokémon TCG',
    retreat: detail.retreat ?? 1,
    flavorText: detail.description || '',
    types: detail.types || ['Colorless'],
    images: {
      small: `${detail.image}/low.webp`,
      large: `${detail.image}/high.webp`,
    },
    abilities: (detail.abilities || []).map((ab) => ({
      name: ab.name,
      type: ab.type || 'Ability',
      text: ab.effect || '',
    })),
    attacks: (detail.attacks || []).map((atk) => ({
      name: atk.name,
      cost: atk.cost || ['Colorless'],
      convertedEnergyCost: atk.cost?.length || 1,
      damage: atk.damage !== undefined ? String(atk.damage) : '',
      text: atk.effect || '',
    })),
    weaknesses: (detail.weaknesses || []).map((w) => ({
      type: w.type,
      value: w.value || '×2',
    })),
    resistances: (detail.resistances || []).map((r) => ({
      type: r.type,
      value: r.value || '-30',
    })),
  };
}

export async function getCardData(pokemonName: string): Promise<TcgCard | null> {
  const searchName = normalizeName(pokemonName);
  const cached = cardCache.get(searchName);
  if (cached) return cached;

  try {
    const listRes = await fetch(
      `${TCGDEX_BASE_URL}/cards?name=${encodeURIComponent(searchName)}`,
      { next: { revalidate: 86400 } }
    );
    if (!listRes.ok) return null;

    const briefs: TcgDexBrief[] = await listRes.json();
    const withImages = briefs.filter((c) => Boolean(c.image)).reverse();
    if (withImages.length === 0) return null;

    for (const candidate of withImages.slice(0, 5)) {
      const detailRes = await fetch(`${TCGDEX_BASE_URL}/cards/${candidate.id}`, {
        next: { revalidate: 86400 },
      });
      if (!detailRes.ok) continue;

      const detail: TcgDexDetail = await detailRes.json();
      if (
        detail.category === 'Pokemon' &&
        detail.image &&
        detail.hp &&
        detail.attacks &&
        detail.attacks.length > 0
      ) {
        const mapped = mapDetailToCard(detail);
        cardCache.set(searchName, mapped);
        return mapped;
      }
    }

    return null;
  } catch (error) {
    console.error(`Error fetching TCGdex data for ${pokemonName}:`, error);
    return null;
  }
}

export async function getTrainerCardArt(queryNames: string[]) {
  const cacheKey = queryNames[0].toLowerCase();
  const cached = trainerArtCache.get(cacheKey);
  if (cached) return cached;

  for (const name of queryNames) {
    try {
      const listRes = await fetch(
        `${TCGDEX_BASE_URL}/cards?name=${encodeURIComponent(name)}`,
        { next: { revalidate: 86400 } }
      );
      if (!listRes.ok) continue;

      const briefs: TcgDexBrief[] = await listRes.json();
      const withImages = briefs.filter((c) => Boolean(c.image)).reverse();

      for (const candidate of withImages.slice(0, 3)) {
        const detailRes = await fetch(`${TCGDEX_BASE_URL}/cards/${candidate.id}`, {
          next: { revalidate: 86400 },
        });
        if (!detailRes.ok) continue;

        const detail: TcgDexDetail = await detailRes.json();
        if (detail.image && detail.category !== 'Pokemon') {
          const result = {
            small: `${detail.image}/low.webp`,
            large: `${detail.image}/high.webp`,
            setName: detail.set?.name,
            illustrator: detail.illustrator,
            rarity: detail.rarity,
          };
          trainerArtCache.set(cacheKey, result);
          return result;
        }
      }
    } catch {
      continue;
    }
  }

  return null;
}

export async function searchCards(query: string, limit = 16): Promise<TcgCard[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  try {
    const listRes = await fetch(
      `${TCGDEX_BASE_URL}/cards?name=${encodeURIComponent(clean)}`,
      { next: { revalidate: 3600 } }
    );
    if (!listRes.ok) return [];

    const briefs: TcgDexBrief[] = await listRes.json();
    const candidates = briefs.filter((b) => Boolean(b.image)).reverse().slice(0, limit);

    const details = await Promise.all(
      candidates.map(async (c) => {
        try {
          const res = await fetch(`${TCGDEX_BASE_URL}/cards/${c.id}`, {
            next: { revalidate: 86400 },
          });
          if (!res.ok) return null;
          const d: TcgDexDetail = await res.json();
          if (d.category !== 'Pokemon' || !d.image || !d.hp || !d.attacks?.length) return null;
          return mapDetailToCard(d);
        } catch {
          return null;
        }
      })
    );

    return details.filter((c): c is TcgCard => Boolean(c));
  } catch (err) {
    console.error('searchCards failed:', err);
    return [];
  }
}