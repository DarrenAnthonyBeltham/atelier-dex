import { TcgCard } from '@/types/tcg';

export interface PresetDeck {
  id: string;
  name: string;
  description: string;
  themeColor: string;
  pokemon: string[];
}

export const overpoweredPokemon = [
  'mewtwo',
  'rayquaza',
  'groudon',
  'kyogre',
  'zacian',
  'calyrex-shadow',
  'charizard',
  'giratina',
];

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
];

export const topDecks: PresetDeck[] = [
  {
    id: 'kanto-starters',
    name: 'Kanto Classics',
    description: 'Balanced starter deck with fast attackers and clean synergies.',
    themeColor: 'from-emerald-500 to-amber-500',
    pokemon: ['bulbasaur', 'charmander', 'squirtle', 'pikachu', 'eevee', 'snorlax', 'gengar', 'dragonite'],
  },
  {
    id: 'sun-team',
    name: 'Solar Inferno',
    description: 'Explosive Fire and Grass strikers built for one-shot KOs.',
    themeColor: 'from-orange-500 to-red-600',
    pokemon: ['charizard', 'venusaur', 'arcanine', 'torkoal', 'houndoom', 'incineroar', 'blaziken', 'volcarona'],
  },
  {
    id: 'rain-rush',
    name: 'Tempest Tide',
    description: 'Water and Lightning tempo deck with aggressive pressure.',
    themeColor: 'from-sky-500 to-blue-700',
    pokemon: ['kyogre', 'greninja', 'swampert', 'gyarados', 'zapdos', 'raichu', 'kingdra', 'lapras'],
  },
  {
    id: 'shadow-psychic',
    name: 'Phantom Veil',
    description: 'Psychic and Ghost control specialists with eerie burst damage.',
    themeColor: 'from-purple-500 to-fuchsia-700',
    pokemon: ['mewtwo', 'calyrex-shadow', 'gardevoir', 'mimikyu', 'umbreon', 'espeon', 'hatterene', 'alakazam'],
  },
  {
    id: 'iron-dragon',
    name: 'Iron & Scales',
    description: 'Heavy Dragon and Steel titans with massive HP pools.',
    themeColor: 'from-slate-400 to-indigo-600',
    pokemon: ['rayquaza', 'garchomp', 'metagross', 'lucario', 'zacian', 'scizor', 'tyranitar', 'salamence'],
  },
  {
    id: 'legendary-clash',
    name: 'Mythic Legends',
    description: 'All-star Legendary deck featuring the strongest apex cards.',
    themeColor: 'from-amber-400 to-rose-600',
    pokemon: ['mewtwo', 'rayquaza', 'groudon', 'kyogre', 'lugia', 'giratina', 'arceus', 'darkrai'],
  },
];