export interface TcgAttack {
  name: string;
  cost?: string[];
  convertedEnergyCost?: number;
  damage: string;
  text: string;
}

export interface TcgAbility {
  name: string;
  type?: string;
  text: string;
}

export interface TcgWeakness {
  type: string;
  value: string;
}

export type TrainerEffect = 'HEAL_40' | 'DRAW_2' | 'ENERGY_TURBO' | 'BOSS_ORDERS';

export interface TcgCard {
  id: string;
  name: string;
  cardKind?: 'POKEMON' | 'TRAINER';
  trainerEffect?: TrainerEffect;
  description?: string;
  hp?: string;
  stage?: string;
  rarity?: string;
  setName?: string;
  illustrator?: string;
  retreat?: number;
  flavorText?: string;
  types?: string[];
  images: {
    small: string;
    large: string;
  };
  abilities?: TcgAbility[];
  attacks?: TcgAttack[];
  weaknesses?: TcgWeakness[];
}

export interface CardInstance {
  instanceId: string;
  card: TcgCard;
  currentHp: number;
  maxHp: number;
  energy: number;
}

export interface BattleEvent {
  id: string;
  type: 'ATTACK' | 'DEFEND' | 'ENERGY' | 'HEAL' | 'KO' | 'TRAINER' | 'SUMMON';
  actorId: 'player1' | 'player2';
  targetId: 'player1' | 'player2';
  element: string;
  damage?: number;
  isSuperEffective?: boolean;
  wasBlocked?: boolean;
  label?: string;
  subtitle?: string;
  cardName?: string;
  cardImage?: string;
  timestamp: number;
}

export interface PlayerState {
  id: 'player1' | 'player2';
  name: string;
  username?: string;
  avatar: string;
  isGuarding: boolean;
  hand: CardInstance[];
  prizeCards: CardInstance[];
  deck: CardInstance[];
  activePokemon: CardInstance | null;
  bench: (CardInstance | null)[];
  discardPile: CardInstance[];
}

export interface GameState {
  gameId: string;
  status: 'PLAYING' | 'FINISHED';
  winnerId: string | null;
  statsRecorded?: boolean;
  players: [PlayerState, PlayerState];
  activePlayerId: 'player1' | 'player2';
  turn: number;
  energyAttachedThisTurn: boolean;
  lastEvent: BattleEvent | null;
  log: string[];
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderAvatar: string;
  seat?: 'player1' | 'player2' | 'spectator';
  text: string;
  timestamp: number;
}

export interface MatchRecord {
  id: string;
  opponentName: string;
  result: 'WIN' | 'LOSS';
  timestamp: number;
}

export interface PublicProfile {
  username: string;
  displayName: string;
  avatar: string;
  wins: number;
  losses: number;
  winStreak: number;
  bestStreak: number;
  friends: string[];
  customDeck: string[];
  matchHistory: MatchRecord[];
}