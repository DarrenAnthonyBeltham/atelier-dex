import { TcgCard, TrainerEffect } from '@/types/tcg';
import { BattleElement } from '@/lib/elements';

export type DeckDifficulty = 'Starter' | 'Intermediate' | 'Pro';
export type DeckPlaystyle = 'Balanced' | 'Aggro' | 'Tempo' | 'Control' | 'Tank' | 'Hyper Carry';

export interface PresetDeck {
  id: string;
  name: string;
  description: string;
  themeColor: string;
  playstyle: DeckPlaystyle;
  difficulty: DeckDifficulty;
  primaryElements: BattleElement[];
  acePokemon: string;
  pokemon: string[];
  trainerMix: TrainerEffect[];
}

export const overpoweredPokemon = [
  'mewtwo',
  'rayquaza',
  'charizard',
  'lugia',
  'giratina',
  'groudon',
  'kyogre',
  'umbreon',
  'gengar',
  'zacian',
];

export const TRAINER_ART_QUERIES: Record<TrainerEffect, string[]> = {
  HEAL_40: ['Hyper Potion', 'Potion'],
  DRAW_2: ["Professor's Research", 'Professor Oak'],
  ENERGY_TURBO: ['Double Turbo Energy', 'Energy Switch'],
  BOSS_ORDERS: ["Boss's Orders", 'Lysandre'],
  CRUSHING_HAMMER: ['Crushing Hammer', 'Enhanced Hammer'],
  FREE_SWITCH: ['Switch', 'Escape Rope'],
  PIERCE_30: ['Choice Belt', 'Muscle Band', 'PlusPower'],
  AEGIS_CHARM: ['Bravery Charm', 'Big Charm'],
};

export const TRAINER_CARDS: TcgCard[] = [
  {
    id: 'trainer-potion',
    name: 'Hyper Potion',
    cardKind: 'TRAINER',
    trainerEffect: 'HEAL_40',
    description: 'Heal 40 HP from your Active Pokémon.',
    types: ['Grass'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-research',
    name: "Professor's Research",
    cardKind: 'TRAINER',
    trainerEffect: 'DRAW_2',
    description: 'Draw 2 cards from your deck immediately.',
    types: ['Colorless'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-turbo',
    name: 'Energy Turbo',
    cardKind: 'TRAINER',
    trainerEffect: 'ENERGY_TURBO',
    description: 'Attach +1 bonus Energy directly to your Active Pokémon.',
    types: ['Lightning'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-boss',
    name: "Boss's Orders",
    cardKind: 'TRAINER',
    trainerEffect: 'BOSS_ORDERS',
    description: "Force your opponent to swap their Active Pokémon with a Benched one.",
    types: ['Darkness'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-hammer',
    name: 'Crushing Hammer',
    cardKind: 'TRAINER',
    trainerEffect: 'CRUSHING_HAMMER',
    description: "Discard 1 Energy from your opponent's Active Pokémon.",
    types: ['Metal'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-switch',
    name: 'Escape Switch',
    cardKind: 'TRAINER',
    trainerEffect: 'FREE_SWITCH',
    description: 'Swap your Active Pokémon with a Benched Pokémon for 0 Energy.',
    types: ['Colorless'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-belt',
    name: 'Choice Belt',
    cardKind: 'TRAINER',
    trainerEffect: 'PIERCE_30',
    description: "Deal 30 piercing damage straight to your opponent's Active Pokémon.",
    types: ['Fighting'],
    images: { small: '', large: '' },
  },
  {
    id: 'trainer-charm',
    name: 'Bravery Charm',
    cardKind: 'TRAINER',
    trainerEffect: 'AEGIS_CHARM',
    description: 'Activate a 50% Guard Shield on your Active Pokémon without ending your turn.',
    types: ['Water'],
    images: { small: '', large: '' },
  },
];

export const topDecks: PresetDeck[] = [
  {
    id: 'kanto-starters',
    name: 'Kanto Classics',
    description: 'Balanced starter deck with versatile attackers and steady card draw.',
    themeColor: 'from-emerald-500 to-amber-500',
    playstyle: 'Balanced',
    difficulty: 'Starter',
    primaryElements: ['Fire', 'Water', 'Grass', 'Lightning'],
    acePokemon: 'dragonite',
    pokemon: ['bulbasaur', 'charmander', 'squirtle', 'pikachu', 'eevee', 'snorlax', 'gengar', 'dragonite'],
    trainerMix: ['HEAL_40', 'DRAW_2', 'ENERGY_TURBO', 'FREE_SWITCH'],
  },
  {
    id: 'sun-team',
    name: 'Solar Inferno',
    description: 'Explosive Fire and Grass strikers built for high-burst one-shot KOs.',
    themeColor: 'from-orange-500 to-red-600',
    playstyle: 'Aggro',
    difficulty: 'Starter',
    primaryElements: ['Fire', 'Grass'],
    acePokemon: 'charizard',
    pokemon: ['charizard', 'venusaur', 'arcanine', 'torkoal', 'houndoom', 'incineroar', 'blaziken', 'volcarona'],
    trainerMix: ['ENERGY_TURBO', 'PIERCE_30', 'DRAW_2', 'BOSS_ORDERS'],
  },
  {
    id: 'rain-rush',
    name: 'Tempest Tide',
    description: 'Water and Lightning tempo deck with fast energy acceleration and swaps.',
    themeColor: 'from-sky-500 to-blue-700',
    playstyle: 'Tempo',
    difficulty: 'Intermediate',
    primaryElements: ['Water', 'Lightning'],
    acePokemon: 'kyogre',
    pokemon: ['kyogre', 'greninja', 'swampert', 'gyarados', 'zapdos', 'raichu', 'kingdra', 'lapras'],
    trainerMix: ['ENERGY_TURBO', 'FREE_SWITCH', 'DRAW_2', 'AEGIS_CHARM'],
  },
  {
    id: 'skybound-gale',
    name: 'Skybound Gale',
    description: 'High-mobility Wind specialists that shred Grass and Fighting squads.',
    themeColor: 'from-cyan-400 to-sky-600',
    playstyle: 'Tempo',
    difficulty: 'Intermediate',
    primaryElements: ['Wind', 'Dragon'],
    acePokemon: 'lugia',
    pokemon: ['lugia', 'pidgeot', 'staraptor', 'corviknight', 'tornadus', 'togekiss', 'altaria', 'swellow'],
    trainerMix: ['FREE_SWITCH', 'DRAW_2', 'PIERCE_30', 'AEGIS_CHARM'],
  },
  {
    id: 'shadow-psychic',
    name: 'Phantom Veil',
    description: 'Psychic and Darkness control deck that strips energy and disrupts setups.',
    themeColor: 'from-purple-500 to-fuchsia-700',
    playstyle: 'Control',
    difficulty: 'Pro',
    primaryElements: ['Psychic', 'Darkness'],
    acePokemon: 'mewtwo',
    pokemon: ['mewtwo', 'calyrex-shadow', 'gardevoir', 'mimikyu', 'umbreon', 'espeon', 'hatterene', 'alakazam'],
    trainerMix: ['CRUSHING_HAMMER', 'BOSS_ORDERS', 'DRAW_2', 'HEAL_40'],
  },
  {
    id: 'titan-quake',
    name: 'Titan Quake',
    description: 'Relentless Fighting bruisers designed to crush Darkness and Metal walls.',
    themeColor: 'from-amber-700 to-orange-600',
    playstyle: 'Aggro',
    difficulty: 'Intermediate',
    primaryElements: ['Fighting', 'Darkness'],
    acePokemon: 'groudon',
    pokemon: ['groudon', 'lucario', 'machamp', 'tyranitar', 'rhyperior', 'excadrill', 'lycanroc', 'koraidon'],
    trainerMix: ['PIERCE_30', 'ENERGY_TURBO', 'HEAL_40', 'CRUSHING_HAMMER'],
  },
  {
    id: 'iron-dragon',
    name: 'Iron & Scales',
    description: 'Heavy Dragon and Steel titans with massive HP pools and fortress shields.',
    themeColor: 'from-slate-400 to-indigo-600',
    playstyle: 'Tank',
    difficulty: 'Pro',
    primaryElements: ['Metal', 'Dragon'],
    acePokemon: 'rayquaza',
    pokemon: ['rayquaza', 'garchomp', 'metagross', 'lucario', 'zacian', 'scizor', 'tyranitar', 'salamence'],
    trainerMix: ['AEGIS_CHARM', 'HEAL_40', 'ENERGY_TURBO', 'CRUSHING_HAMMER'],
  },
  {
    id: 'legendary-clash',
    name: 'Mythic Legends',
    description: 'All-star apex Legendaries with overwhelming late-game power.',
    themeColor: 'from-amber-400 to-rose-600',
    playstyle: 'Hyper Carry',
    difficulty: 'Pro',
    primaryElements: ['Dragon', 'Psychic', 'Fire', 'Water'],
    acePokemon: 'arceus',
    pokemon: ['mewtwo', 'rayquaza', 'groudon', 'kyogre', 'lugia', 'giratina', 'arceus', 'darkrai'],
    trainerMix: ['ENERGY_TURBO', 'BOSS_ORDERS', 'AEGIS_CHARM', 'DRAW_2'],
  },
];

export function getPresetDeckById(deckId?: string): PresetDeck {
  return topDecks.find((d) => d.id === deckId) || topDecks[0];
}