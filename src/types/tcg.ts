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

export type TrainerEffect =
  | 'HEAL_40'
  | 'DRAW_2'
  | 'ENERGY_TURBO'
  | 'BOSS_ORDERS'
  | 'CRUSHING_HAMMER'
  | 'FREE_SWITCH'
  | 'PIERCE_30'
  | 'AEGIS_CHARM';

export type RoomVisibility = 'PUBLIC' | 'PRIVATE' | 'FRIENDS_ONLY';
export type StatusCondition = 'BURNED' | 'POISONED' | 'PARALYZED';
export type BotDifficulty = 'ROOKIE' | 'GYM_LEADER' | 'CHAMPION';
export type RankTier = 'POKE_BALL' | 'GREAT_BALL' | 'ULTRA_BALL' | 'MASTER_BALL';

export interface TcgCard {
  id: string;
  name: string;
  cardKind?: 'POKEMON' | 'TRAINER';
  trainerEffect?: TrainerEffect;
  description?: string;
  hp?: string;
  stage?: string;
  evolvesFrom?: string;
  dexId?: number[];
  localId?: string;
  setTotal?: number;
  regulationMark?: string;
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
  resistances?: TcgWeakness[];
}

export interface CardInstance {
  instanceId: string;
  card: TcgCard;
  currentHp: number;
  maxHp: number;
  energy: number;
  status?: StatusCondition | null;
}

export interface CoinFlipEvent {
  id: string;
  result: 'HEADS' | 'TAILS';
  reason: string;
  winnerLabel: string;
  timestamp: number;
}

export interface BattleEvent {
  id: string;
  type: 'ATTACK' | 'DEFEND' | 'ENERGY' | 'HEAL' | 'KO' | 'TRAINER' | 'SUMMON' | 'STATUS';
  actorId: 'player1' | 'player2';
  targetId: 'player1' | 'player2';
  element: string;
  damage?: number;
  isSuperEffective?: boolean;
  wasBlocked?: boolean;
  statusApplied?: StatusCondition;
  label?: string;
  subtitle?: string;
  cardName?: string;
  cardImage?: string;
  timestamp: number;
}

export interface PresenceEntry {
  name: string;
  avatar: string;
  role: 'player1' | 'player2' | 'spectator';
  lastSeen: number;
}

export interface PlayerState {
  id: 'player1' | 'player2';
  name: string;
  username?: string;
  avatar: string;
  occupiedBy?: string | null;
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
  deckId?: string;
  customPokemon?: string[];
  ready?: boolean;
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
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  visibility: RoomVisibility;
  hostName: string;
  hostUsername?: string;
  deckId: string;
  customPokemon?: string[];
  createdAt: number;
  presence?: Record<string, PresenceEntry>;
  turnDeadline?: number;
  rematchVotes?: ('player1' | 'player2')[];
  lastCoinFlip?: CoinFlipEvent | null;
  winnerId: string | null;
  statsRecorded?: boolean;
  players: [PlayerState, PlayerState];
  activePlayerId: 'player1' | 'player2';
  turn: number;
  energyAttachedThisTurn: boolean;
  lastEvent: BattleEvent | null;
  log: string[];
}

export interface LobbySummary {
  roomId: string;
  visibility: RoomVisibility;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  hostName: string;
  hostUsername?: string;
  deckId: string;
  playerCount: number;
  spectatorCount: number;
  hasBot?: boolean;
  maxPlayers: number;
  createdAt: number;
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
  eloDelta?: number;
  timestamp: number;
}

export interface SavedDeckSlot {
  id: string;
  name: string;
  pokemon: string[];
  updatedAt: number;
}

export interface PublicProfile {
  username: string;
  displayName: string;
  avatar: string;
  elo: number;
  tier: RankTier;
  wins: number;
  losses: number;
  winStreak: number;
  bestStreak: number;
  friends: string[];
  customDeck: string[];
  savedDecks: SavedDeckSlot[];
  matchHistory: MatchRecord[];
}

export interface LeaderboardEntry {
  rank: number;
  username: string;
  displayName: string;
  avatar: string;
  elo: number;
  tier: RankTier;
  wins: number;
  losses: number;
  winStreak: number;
  winRate: number;
}

export interface PokemonSpotlightData {
  pokedexId: number;
  name: string;
  genus: string;
  lore: string;
  heightMeters: string;
  weightKg: string;
  artwork: string;
  element: string;
  stats: {
    hp: number;
    attack: number;
    defense: number;
    speed: number;
  };
  card: {
    id: string;
    name: string;
    image: string;
    illustrator: string;
    setName: string;
    rarity: string;
    hp: string;
  };
}