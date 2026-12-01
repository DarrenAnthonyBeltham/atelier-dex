import { TcgCard } from '@/types/tcg';

export type BattleElement =
  | 'Fire'
  | 'Water'
  | 'Grass'
  | 'Lightning'
  | 'Wind'
  | 'Psychic'
  | 'Fighting'
  | 'Darkness'
  | 'Metal'
  | 'Dragon';

export interface ElementMeta {
  icon: string;
  color: string;
  counters: BattleElement[]; // Deals 1.5x damage to these
  resists: BattleElement[];  // Takes 0.75x damage from these
}

export const ELEMENT_MATRIX: Record<BattleElement, ElementMeta> = {
  Fire:      { icon: '🔥', color: 'text-orange-400 border-orange-500/50 bg-orange-500/15', counters: ['Grass', 'Metal'],      resists: ['Grass', 'Fire'] },
  Water:     { icon: '💧', color: 'text-sky-400 border-sky-500/50 bg-sky-500/15',          counters: ['Fire', 'Fighting'],    resists: ['Fire', 'Water'] },
  Grass:     { icon: '🌿', color: 'text-emerald-400 border-emerald-500/50 bg-emerald-500/15', counters: ['Water', 'Fighting'], resists: ['Water', 'Lightning'] },
  Lightning: { icon: '⚡', color: 'text-amber-300 border-amber-400/50 bg-amber-400/15',    counters: ['Water', 'Wind'],       resists: ['Wind', 'Metal'] },
  Wind:      { icon: '🌪️', color: 'text-cyan-300 border-cyan-400/50 bg-cyan-400/15',      counters: ['Grass', 'Fighting'],   resists: ['Fighting', 'Grass'] },
  Psychic:   { icon: '🔮', color: 'text-fuchsia-400 border-fuchsia-500/50 bg-fuchsia-500/15', counters: ['Fighting', 'Psychic'], resists: ['Fighting'] },
  Fighting:  { icon: '🥊', color: 'text-amber-600 border-amber-600/50 bg-amber-700/20',    counters: ['Darkness', 'Metal'],   resists: ['Darkness'] },
  Darkness:  { icon: '🌑', color: 'text-purple-400 border-purple-500/50 bg-purple-500/15', counters: ['Psychic'],             resists: ['Psychic', 'Darkness'] },
  Metal:     { icon: '⚙️', color: 'text-slate-300 border-slate-400/50 bg-slate-500/20',    counters: ['Wind', 'Dragon'],      resists: ['Wind', 'Psychic', 'Grass'] },
  Dragon:    { icon: '🐉', color: 'text-yellow-400 border-yellow-500/50 bg-yellow-500/15', counters: ['Dragon', 'Lightning'], resists: ['Fire', 'Water', 'Grass'] },
};

const WIND_POKEMON_KEYWORDS = [
  'pidgey', 'pidgeot', 'lugia', 'rayquaza', 'salamence', 'dragonite',
  'tornadus', 'staraptor', 'corviknight', 'swellow', 'noivern', 'skarmory',
  'altaria', 'togekiss', 'articuno', 'zapdos', 'moltres', 'ho-oh', 'talonflame',
];

export function resolveCardElement(card: TcgCard): BattleElement {
  const lowerName = card.name.toLowerCase();
  const rawType = card.types?.[0] || 'Colorless';

  // Map Flying/Wind Pokémon (especially Colorless ones) to the Wind element
  if (
    rawType === 'Colorless' ||
    WIND_POKEMON_KEYWORDS.some((kw) => lowerName.includes(kw))
  ) {
    if (rawType === 'Colorless' || lowerName.includes('pidge') || lowerName.includes('lugia') || lowerName.includes('tornadus') || lowerName.includes('corviknight') || lowerName.includes('staraptor')) {
      return 'Wind';
    }
  }

  if (rawType in ELEMENT_MATRIX) {
    return rawType as BattleElement;
  }
  if (rawType === 'Fairy') return 'Psychic';
  return 'Wind';
}

export interface MatchupResult {
  attackerElement: BattleElement;
  defenderElement: BattleElement;
  multiplier: number;
  status: 'COUNTER' | 'RESIST' | 'NEUTRAL';
  label: string;
}

export function getElementMatchup(attacker: TcgCard, defender: TcgCard): MatchupResult {
  const atkEl = resolveCardElement(attacker);
  const defEl = resolveCardElement(defender);

  const atkMeta = ELEMENT_MATRIX[atkEl];
  const defMeta = ELEMENT_MATRIX[defEl];

  if (atkMeta.counters.includes(defEl)) {
    return {
      attackerElement: atkEl,
      defenderElement: defEl,
      multiplier: 1.5,
      status: 'COUNTER',
      label: `${atkMeta.icon} Counter ×1.5`,
    };
  }

  if (defMeta.resists.includes(atkEl)) {
    return {
      attackerElement: atkEl,
      defenderElement: defEl,
      multiplier: 0.75,
      status: 'RESIST',
      label: `${defMeta.icon} Resisted ×0.75`,
    };
  }

  return {
    attackerElement: atkEl,
    defenderElement: defEl,
    multiplier: 1,
    status: 'NEUTRAL',
    label: 'Neutral ×1',
  };
}