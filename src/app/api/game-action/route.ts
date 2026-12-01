import { NextRequest, NextResponse } from 'next/server';
import Pusher from 'pusher';
import crypto from 'crypto';
import {
  BattleEvent,
  BotDifficulty,
  CardInstance,
  CoinFlipEvent,
  GameState,
  PlayerState,
  RoomVisibility,
  StatusCondition,
  TcgCard,
} from '@/types/tcg';
import { getCardData, getTrainerCardArt } from '@/lib/tcgData';
import { getPresetDeckById, TRAINER_ART_QUERIES, TRAINER_CARDS } from '@/lib/metaData';
import { deleteRoom, getGame, saveGame } from '@/lib/redis';
import { getCurrentUser, getUserByUsername, recordMatchResult } from '@/lib/auth';
import { getElementMatchup, resolveCardElement } from '@/lib/elements';
import { BOT_PROFILES, decideBotAction } from '@/lib/botEngine';
import { sanitizeGameState } from '@/lib/stateSanitizer';

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID!,
  key: process.env.PUSHER_KEY!,
  secret: process.env.PUSHER_SECRET!,
  cluster: process.env.PUSHER_CLUSTER!,
  useTLS: true,
});

const STALE_PRESENCE_MS = 65_000;
const TURN_DURATION_MS = 45_000;

const FALLBACK_CARDS: TcgCard[] = [
  {
    id: 'fallback-pikachu',
    name: 'Pikachu',
    cardKind: 'POKEMON',
    hp: '70',
    stage: 'Basic',
    rarity: 'Classic',
    setName: 'Base Set',
    retreat: 1,
    types: ['Lightning'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/58/low.webp',
      large: 'https://assets.tcgdex.net/en/base/base1/58/high.webp',
    },
    attacks: [
      { name: 'Gnaw', cost: ['Colorless'], convertedEnergyCost: 1, damage: '20', text: '' },
      { name: 'Thunder Jolt', cost: ['Lightning', 'Colorless'], convertedEnergyCost: 2, damage: '40', text: '' },
    ],
    weaknesses: [{ type: 'Fighting', value: '×2' }],
  },
  {
    id: 'fallback-charmander',
    name: 'Charmander',
    cardKind: 'POKEMON',
    hp: '70',
    stage: 'Basic',
    rarity: 'Classic',
    setName: 'Base Set',
    retreat: 1,
    types: ['Fire'],
    images: {
      small: 'https://assets.tcgdex.net/en/base/base1/46/low.webp',
      large: 'https://assets.tcgdex.net/en/base/base1/46/high.webp',
    },
    attacks: [
      { name: 'Scratch', cost: ['Colorless'], convertedEnergyCost: 1, damage: '20', text: '' },
      { name: 'Ember', cost: ['Fire', 'Colorless'], convertedEnergyCost: 2, damage: '40', text: '' },
    ],
    weaknesses: [{ type: 'Water', value: '×2' }],
  },
];

function toInstance(card: TcgCard): CardInstance {
  const isTrainer = card.cardKind === 'TRAINER';
  const maxHp = isTrainer ? 0 : parseInt(card.hp || '70', 10) || 70;
  return {
    instanceId: crypto.randomUUID(),
    card: {
      ...card,
      cardKind: isTrainer ? 'TRAINER' : 'POKEMON',
      types: card.types || ['Colorless'],
    },
    currentHp: maxHp,
    maxHp,
    energy: 0,
    status: null,
  };
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeEvent(partial: Omit<BattleEvent, 'id' | 'timestamp'>): BattleEvent {
  return { ...partial, id: crypto.randomUUID(), timestamp: Date.now() };
}

function flipCoin(reason: string, headsLabel: string, tailsLabel: string): CoinFlipEvent {
  const result = crypto.randomInt(0, 2) === 0 ? 'HEADS' : 'TAILS';
  return {
    id: crypto.randomUUID(),
    result,
    reason,
    winnerLabel: result === 'HEADS' ? headsLabel : tailsLabel,
    timestamp: Date.now(),
  };
}

function pruneStalePresence(state: GameState): void {
  const now = Date.now();
  const presence = state.presence || {};
  for (const [cid, entry] of Object.entries(presence)) {
    if (now - entry.lastSeen > STALE_PRESENCE_MS) {
      delete presence[cid];
      if (state.status === 'WAITING') {
        state.players.forEach((p) => {
          if (!p.isBot && p.occupiedBy === cid) {
            p.occupiedBy = null;
            p.ready = false;
            p.name = 'Open Slot';
            p.username = undefined;
          }
        });
      }
    }
  }
  state.presence = presence;
}

function touchPresence(
  state: GameState,
  clientId: string,
  name?: string,
  avatar?: string
): void {
  if (!clientId) return;
  const presence = state.presence || {};
  const seat = state.players.find((p) => !p.isBot && p.occupiedBy === clientId)?.id;
  const existing = presence[clientId];
  presence[clientId] = {
    name: String(name || existing?.name || 'Trainer').slice(0, 20),
    avatar: String(avatar || existing?.avatar || '⚡'),
    role: seat || 'spectator',
    lastSeen: Date.now(),
  };
  state.presence = presence;
}

function isRoomEmpty(state: GameState): boolean {
  const liveCount = Object.keys(state.presence || {}).length;
  const humanSeatedCount = state.players.filter((p) => Boolean(p.occupiedBy) && !p.isBot).length;
  return liveCount === 0 && humanSeatedCount === 0;
}

async function getHydratedTrainers(): Promise<TcgCard[]> {
  return Promise.all(
    TRAINER_CARDS.map(async (trainer) => {
      const queries = trainer.trainerEffect
        ? TRAINER_ART_QUERIES[trainer.trainerEffect]
        : [trainer.name];
      const art = await getTrainerCardArt(queries).catch(() => null);
      if (!art) return trainer;
      return {
        ...trainer,
        images: { small: art.small, large: art.large },
        setName: art.setName || 'Trainer Collection',
        illustrator: art.illustrator || 'Pokémon TCG',
        rarity: art.rarity || 'Trainer',
      };
    })
  );
}

async function buildDeckForPlayer(
  deckId: string | undefined,
  customPokemon: string[] | undefined,
  hydratedTrainers: TcgCard[]
): Promise<{ deck: CardInstance[]; label: string }> {
  const chosenDeck = getPresetDeckById(deckId);
  const isCustom =
    deckId === 'custom' && Array.isArray(customPokemon) && customPokemon.length >= 4;
  const pokemonNames = isCustom ? customPokemon!.slice(0, 8) : chosenDeck.pokemon;
  const label = isCustom ? 'Custom League Deck' : chosenDeck.name;

  const fetched = await Promise.all(
    pokemonNames.map((name) => getCardData(name).catch(() => null))
  );
  const pool = fetched.filter((c): c is TcgCard => Boolean(c));
  const pokemonPool = pool.length > 0 ? pool : FALLBACK_CARDS;

  const deckTrainerPool = hydratedTrainers.filter((t) =>
    Boolean(t.trainerEffect && chosenDeck.trainerMix.includes(t.trainerEffect))
  );
  const activeTrainers =
    isCustom || deckTrainerPool.length === 0 ? hydratedTrainers : deckTrainerPool;

  const monCards = Array.from({ length: 22 }, (_, i) =>
    toInstance(pokemonPool[i % pokemonPool.length])
  );
  const trainerCards = Array.from({ length: 8 }, (_, i) =>
    toInstance(activeTrainers[i % activeTrainers.length])
  );

  return { deck: shuffle([...monCards, ...trainerCards]), label };
}

function drawOpeningHand(deck: CardInstance[]): CardInstance[] {
  const mons = deck.filter((c) => c.card.cardKind !== 'TRAINER');
  const hand: CardInstance[] = [];
  for (let i = 0; i < 2 && mons.length > 0; i++) {
    const pick = mons[i];
    const idx = deck.findIndex((c) => c.instanceId === pick.instanceId);
    if (idx !== -1) hand.push(...deck.splice(idx, 1));
  }
  hand.push(...deck.splice(0, 3));
  return hand;
}

async function dealMatchIntoState(existing: GameState): Promise<GameState> {
  const hydratedTrainers = await getHydratedTrainers();
  const p1 = existing.players[0];
  const p2 = existing.players[1];

  const [built1, built2] = await Promise.all([
    buildDeckForPlayer(p1.deckId || existing.deckId, p1.customPokemon || existing.customPokemon, hydratedTrainers),
    buildDeckForPlayer(p2.deckId || existing.deckId, p2.customPokemon || existing.customPokemon, hydratedTrainers),
  ]);

  const p1Name = p1.occupiedBy ? p1.name : 'Player 1';
  const p2Name = p2.occupiedBy ? p2.name : 'Player 2';

  const openingFlip = flipCoin(
    'Opening Turn Coin Flip',
    `${p1Name} Moves First!`,
    `${p2Name} Moves First!`
  );
  const firstPlayerId: 'player1' | 'player2' =
    openingFlip.result === 'HEADS' ? 'player1' : 'player2';

  return {
    ...existing,
    status: 'PLAYING',
    winnerId: null,
    statsRecorded: false,
    rematchVotes: [],
    activePlayerId: firstPlayerId,
    turn: 1,
    turnDeadline: Date.now() + TURN_DURATION_MS,
    energyAttachedThisTurn: false,
    lastCoinFlip: openingFlip,
    lastEvent: null,
    players: [
      {
        ...p1,
        name: p1Name,
        ready: true,
        isGuarding: false,
        hand: drawOpeningHand(built1.deck),
        prizeCards: built1.deck.splice(0, 3),
        deck: built1.deck,
        activePokemon: null,
        bench: Array(5).fill(null),
        discardPile: [],
      },
      {
        ...p2,
        name: p2Name,
        ready: true,
        isGuarding: false,
        hand: drawOpeningHand(built2.deck),
        prizeCards: built2.deck.splice(0, 3),
        deck: built2.deck,
        activePokemon: null,
        bench: Array(5).fill(null),
        discardPile: [],
      },
    ],
    log: [
      `Match started: ${p1Name} (${built1.label}) vs ${p2Name} (${built2.label}).`,
      `Coin Flip: ${openingFlip.result} — ${openingFlip.winnerLabel}`,
    ],
  };
}

async function verifyRoomAccess(gameState: GameState): Promise<{ allowed: boolean; reason?: string }> {
  if (gameState.visibility !== 'FRIENDS_ONLY' || !gameState.hostUsername) {
    return { allowed: true };
  }
  const viewer = await getCurrentUser().catch(() => null);
  if (!viewer) {
    return {
      allowed: false,
      reason: `This stadium is Friends Only. Log in and add @${gameState.hostUsername} as a friend to enter.`,
    };
  }
  if (viewer.username === gameState.hostUsername) {
    return { allowed: true };
  }
  const host = await getUserByUsername(gameState.hostUsername);
  if (host && (host.friends || []).includes(viewer.username)) {
    return { allowed: true };
  }
  return {
    allowed: false,
    reason: `Friends Only stadium hosted by @${gameState.hostUsername}. Add each other as friends first.`,
  };
}

async function finalizeWinner(gameState: GameState, winner: PlayerState, loser: PlayerState) {
  gameState.status = 'FINISHED';
  gameState.winnerId = winner.id;
  gameState.rematchVotes = [];
  if (!gameState.statsRecorded) {
    gameState.statsRecorded = true;
    const isBotMatch = gameState.players.some((p) => Boolean(p.isBot));
    await recordMatchResult(
      winner.isBot ? undefined : winner.username,
      winner.name,
      loser.isBot ? undefined : loser.username,
      loser.name,
      isBotMatch
    );
  }
}

async function advanceTurn(gameState: GameState, allowStatusEvent = false) {
  const currentPlayer = gameState.players.find((p) => p.id === gameState.activePlayerId)!;
  const nextPlayer = gameState.players.find((p) => p.id !== gameState.activePlayerId)!;

  if (currentPlayer.activePokemon?.status === 'PARALYZED') {
    currentPlayer.activePokemon.status = null;
    gameState.log.push(`${currentPlayer.activePokemon.card.name} recovered from Paralysis.`);
  }

  gameState.activePlayerId = nextPlayer.id;
  gameState.turn += 1;
  gameState.turnDeadline = Date.now() + TURN_DURATION_MS;
  gameState.energyAttachedThisTurn = false;
  nextPlayer.isGuarding = false;

  const nextActive = nextPlayer.activePokemon;
  if (nextActive && (nextActive.status === 'BURNED' || nextActive.status === 'POISONED')) {
    const statusLabel = nextActive.status === 'BURNED' ? 'Burn' : 'Poison';
    nextActive.currentHp = Math.max(0, nextActive.currentHp - 10);
    gameState.log.push(`${nextActive.card.name} took 10 ${statusLabel} damage!`);

    if (nextActive.currentHp <= 0) {
      nextPlayer.discardPile.push(nextActive);
      nextPlayer.activePokemon = null;
      gameState.log.push(`${nextActive.card.name} fainted from ${statusLabel}!`);

      gameState.lastEvent = makeEvent({
        type: 'KO',
        actorId: currentPlayer.id,
        targetId: nextPlayer.id,
        element: nextActive.status === 'BURNED' ? 'Fire' : 'Darkness',
        damage: 10,
        statusApplied: nextActive.status,
        label: `KO · ${statusLabel}!`,
        subtitle: `${nextActive.card.name} succumbed to ${statusLabel}`,
        cardName: nextActive.card.name,
        cardImage: nextActive.card.images.small,
      });

      const prize = currentPlayer.prizeCards.pop();
      if (prize) currentPlayer.hand.push(prize);

      const nextHasBench = nextPlayer.bench.some((b) => b !== null);
      if (currentPlayer.prizeCards.length === 0 || !nextHasBench) {
        gameState.log.push(`${currentPlayer.name} wins the match!`);
        await finalizeWinner(gameState, currentPlayer, nextPlayer);
        return;
      }
    } else if (allowStatusEvent) {
      gameState.lastEvent = makeEvent({
        type: 'STATUS',
        actorId: currentPlayer.id,
        targetId: nextPlayer.id,
        element: nextActive.status === 'BURNED' ? 'Fire' : 'Darkness',
        damage: 10,
        statusApplied: nextActive.status,
        label: `${statusLabel.toUpperCase()} -10`,
        subtitle: `${nextActive.card.name} suffers ${statusLabel} damage`,
        cardName: nextActive.card.name,
        cardImage: nextActive.card.images.small,
      });
    }
  }

  if (nextPlayer.deck.length > 0) {
    const drawn = nextPlayer.deck.shift()!;
    nextPlayer.hand.push(drawn);
    gameState.log.push(`Turn ${gameState.turn}: ${nextPlayer.name} drew a card.`);
  } else {
    gameState.log.push(`${nextPlayer.name} decked out! ${currentPlayer.name} wins!`);
    await finalizeWinner(gameState, currentPlayer, nextPlayer);
  }
}

function detectStatusCandidate(
  attackText: string,
  element: string
): { status: StatusCondition; explicit: boolean } | null {
  const lower = (attackText || '').toLowerCase();
  if (lower.includes('burn')) return { status: 'BURNED', explicit: true };
  if (lower.includes('poison')) return { status: 'POISONED', explicit: true };
  if (lower.includes('paralyz')) return { status: 'PARALYZED', explicit: true };

  if (element === 'Fire') return { status: 'BURNED', explicit: false };
  if (element === 'Darkness' || element === 'Grass') return { status: 'POISONED', explicit: false };
  if (element === 'Lightning' || element === 'Psychic') {
    return { status: 'PARALYZED', explicit: false };
  }
  return null;
}

async function executeTurnAction(
  gameState: GameState,
  activePlayer: PlayerState,
  opponent: PlayerState,
  action: string,
  payload: Record<string, unknown> = {}
) {
  switch (action) {
    case 'PLAY_TO_BENCH': {
      const idx = activePlayer.hand.findIndex((c) => c.instanceId === payload.instanceId);
      if (idx === -1) break;
      const picked = activePlayer.hand[idx];

      if (picked.card.cardKind === 'TRAINER') {
        activePlayer.hand.splice(idx, 1);
        activePlayer.discardPile.push(picked);

        switch (picked.card.trainerEffect) {
          case 'HEAL_40': {
            if (activePlayer.activePokemon) {
              activePlayer.activePokemon.currentHp = Math.min(
                activePlayer.activePokemon.maxHp,
                activePlayer.activePokemon.currentHp + 40
              );
              const cured = Boolean(activePlayer.activePokemon.status);
              activePlayer.activePokemon.status = null;
              gameState.lastEvent = makeEvent({
                type: 'HEAL',
                actorId: activePlayer.id,
                targetId: activePlayer.id,
                element: 'Grass',
                label: picked.card.name,
                subtitle: `+40 HP${cured ? ' & Status Cured' : ''} on ${activePlayer.activePokemon.card.name}`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} used Hyper Potion (+40 HP${cured ? ', cured status' : ''})!`
              );
            }
            break;
          }
          case 'DRAW_2': {
            for (let i = 0; i < 2; i++) {
              const card = activePlayer.deck.shift();
              if (card) activePlayer.hand.push(card);
            }
            gameState.lastEvent = makeEvent({
              type: 'TRAINER',
              actorId: activePlayer.id,
              targetId: activePlayer.id,
              element: 'Wind',
              label: picked.card.name,
              subtitle: `${activePlayer.name} drew 2 cards`,
              cardName: picked.card.name,
              cardImage: picked.card.images.small,
            });
            gameState.log.push(`${activePlayer.name} used Professor's Research (drew 2)!`);
            break;
          }
          case 'ENERGY_TURBO': {
            if (activePlayer.activePokemon) {
              activePlayer.activePokemon.energy += 1;
              gameState.lastEvent = makeEvent({
                type: 'ENERGY',
                actorId: activePlayer.id,
                targetId: activePlayer.id,
                element: 'Lightning',
                label: picked.card.name,
                subtitle: `+1 Bonus Energy to ${activePlayer.activePokemon.card.name}`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} used Energy Turbo on ${activePlayer.activePokemon.card.name}!`
              );
            }
            break;
          }
          case 'BOSS_ORDERS': {
            let oppBenchIdx = payload.targetInstanceId
              ? opponent.bench.findIndex((b) => b?.instanceId === payload.targetInstanceId)
              : -1;
            if (oppBenchIdx === -1) {
              oppBenchIdx = opponent.bench.findIndex((b) => b !== null);
            }
            if (oppBenchIdx !== -1) {
              const pulled = opponent.bench[oppBenchIdx]!;
              if (opponent.activePokemon) opponent.activePokemon.status = null;
              opponent.bench[oppBenchIdx] = opponent.activePokemon;
              opponent.activePokemon = pulled;
              opponent.isGuarding = false;
              gameState.lastEvent = makeEvent({
                type: 'TRAINER',
                actorId: activePlayer.id,
                targetId: opponent.id,
                element: 'Darkness',
                label: picked.card.name,
                subtitle: `Dragged ${pulled.card.name} to Active!`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} used Boss's Orders to drag in ${pulled.card.name}!`
              );
            }
            break;
          }
          case 'CRUSHING_HAMMER': {
            if (opponent.activePokemon && opponent.activePokemon.energy > 0) {
              opponent.activePokemon.energy -= 1;
              gameState.lastEvent = makeEvent({
                type: 'TRAINER',
                actorId: activePlayer.id,
                targetId: opponent.id,
                element: 'Metal',
                label: picked.card.name,
                subtitle: `Stripped 1 Energy from ${opponent.activePokemon.card.name}!`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} used Crushing Hammer to remove 1 Energy from ${opponent.activePokemon.card.name}!`
              );
            }
            break;
          }
          case 'FREE_SWITCH': {
            let myBenchIdx = payload.targetInstanceId
              ? activePlayer.bench.findIndex((b) => b?.instanceId === payload.targetInstanceId)
              : -1;
            if (myBenchIdx === -1) {
              myBenchIdx = activePlayer.bench.findIndex((b) => b !== null);
            }
            if (myBenchIdx !== -1) {
              const incoming = activePlayer.bench[myBenchIdx]!;
              if (activePlayer.activePokemon) activePlayer.activePokemon.status = null;
              activePlayer.bench[myBenchIdx] = activePlayer.activePokemon;
              activePlayer.activePokemon = incoming;
              activePlayer.isGuarding = false;
              gameState.lastEvent = makeEvent({
                type: 'SUMMON',
                actorId: activePlayer.id,
                targetId: activePlayer.id,
                element: resolveCardElement(incoming.card),
                label: picked.card.name,
                subtitle: `Free Swap into ${incoming.card.name}!`,
                cardName: incoming.card.name,
                cardImage: incoming.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} used Escape Switch to bring in ${incoming.card.name}!`
              );
            }
            break;
          }
          case 'PIERCE_30': {
            if (opponent.activePokemon) {
              const defender = opponent.activePokemon;
              defender.currentHp = Math.max(0, defender.currentHp - 30);
              const isKO = defender.currentHp <= 0;

              gameState.lastEvent = makeEvent({
                type: isKO ? 'KO' : 'ATTACK',
                actorId: activePlayer.id,
                targetId: opponent.id,
                element: 'Fighting',
                damage: 30,
                label: isKO ? `KO · ${picked.card.name}!` : picked.card.name,
                subtitle: `30 Piercing DMG to ${defender.card.name}`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(`${activePlayer.name} used Choice Belt for 30 piercing DMG!`);

              if (isKO) {
                opponent.discardPile.push(defender);
                opponent.activePokemon = null;
                gameState.log.push(`${defender.card.name} was Knocked Out!`);

                const prize = activePlayer.prizeCards.pop();
                if (prize) activePlayer.hand.push(prize);

                const opponentHasBench = opponent.bench.some((b) => b !== null);
                if (activePlayer.prizeCards.length === 0 || !opponentHasBench) {
                  gameState.log.push(`${activePlayer.name} wins the match!`);
                  await finalizeWinner(gameState, activePlayer, opponent);
                }
              }
            }
            break;
          }
          case 'AEGIS_CHARM': {
            if (activePlayer.activePokemon) {
              activePlayer.isGuarding = true;
              gameState.lastEvent = makeEvent({
                type: 'DEFEND',
                actorId: activePlayer.id,
                targetId: activePlayer.id,
                element: 'Water',
                label: picked.card.name,
                subtitle: `Free 50% Guard Shield on ${activePlayer.activePokemon.card.name}!`,
                cardName: picked.card.name,
                cardImage: picked.card.images.small,
              });
              gameState.log.push(
                `${activePlayer.name} activated Bravery Charm for a free Guard Shield!`
              );
            }
            break;
          }
        }
        break;
      }

      const [cardToPlay] = activePlayer.hand.splice(idx, 1);
      const summonedElement = resolveCardElement(cardToPlay.card);

      if (!activePlayer.activePokemon) {
        activePlayer.activePokemon = cardToPlay;
        gameState.lastEvent = makeEvent({
          type: 'SUMMON',
          actorId: activePlayer.id,
          targetId: activePlayer.id,
          element: summonedElement,
          label: cardToPlay.card.name,
          subtitle: `${activePlayer.name} enters battle (${summonedElement})`,
          cardName: cardToPlay.card.name,
          cardImage: cardToPlay.card.images.small,
        });
        gameState.log.push(`${activePlayer.name} summoned ${cardToPlay.card.name} to Active!`);
      } else {
        const emptySlot = activePlayer.bench.findIndex((s) => s === null);
        if (emptySlot !== -1) {
          activePlayer.bench[emptySlot] = cardToPlay;
          gameState.lastEvent = makeEvent({
            type: 'SUMMON',
            actorId: activePlayer.id,
            targetId: activePlayer.id,
            element: summonedElement,
            label: cardToPlay.card.name,
            subtitle: `Deployed to Bench (${summonedElement})`,
            cardName: cardToPlay.card.name,
            cardImage: cardToPlay.card.images.small,
          });
          gameState.log.push(`${activePlayer.name} deployed ${cardToPlay.card.name} to Bench.`);
        } else {
          activePlayer.hand.splice(idx, 0, cardToPlay);
        }
      }
      break;
    }

    case 'ATTACH_ENERGY': {
      if (gameState.energyAttachedThisTurn) break;
      const target =
        activePlayer.activePokemon?.instanceId === payload.instanceId
          ? activePlayer.activePokemon
          : activePlayer.bench.find((b) => b?.instanceId === payload.instanceId);

      if (target) {
        target.energy += 1;
        gameState.energyAttachedThisTurn = true;
        const el = resolveCardElement(target.card);
        gameState.lastEvent = makeEvent({
          type: 'ENERGY',
          actorId: activePlayer.id,
          targetId: activePlayer.id,
          element: el,
          label: '+1 ENERGY',
          subtitle: `${target.card.name} now at ${target.energy}⚡`,
          cardName: target.card.name,
          cardImage: target.card.images.small,
        });
        gameState.log.push(`${activePlayer.name} attached Energy to ${target.card.name}.`);
      }
      break;
    }

    case 'DEFEND': {
      if (!activePlayer.activePokemon) break;
      activePlayer.isGuarding = true;
      gameState.lastEvent = makeEvent({
        type: 'DEFEND',
        actorId: activePlayer.id,
        targetId: activePlayer.id,
        element: 'Water',
        label: 'AEGIS GUARD',
        subtitle: `${activePlayer.activePokemon.card.name} cuts next damage by 50%`,
        cardName: activePlayer.activePokemon.card.name,
        cardImage: activePlayer.activePokemon.card.images.small,
      });
      gameState.log.push(
        `${activePlayer.name}'s ${activePlayer.activePokemon.card.name} raised a Guard Shield (-50% DMG)!`
      );
      await advanceTurn(gameState, false);
      break;
    }

    case 'PROMOTE_ACTIVE': {
      const benchIdx = activePlayer.bench.findIndex((b) => b?.instanceId === payload.instanceId);
      if (benchIdx === -1) break;
      const chosen = activePlayer.bench[benchIdx]!;
      const chosenEl = resolveCardElement(chosen.card);

      if (!activePlayer.activePokemon) {
        activePlayer.activePokemon = chosen;
        activePlayer.bench[benchIdx] = null;
        gameState.lastEvent = makeEvent({
          type: 'SUMMON',
          actorId: activePlayer.id,
          targetId: activePlayer.id,
          element: chosenEl,
          label: chosen.card.name,
          subtitle: 'Promoted to Active!',
          cardName: chosen.card.name,
          cardImage: chosen.card.images.small,
        });
        gameState.log.push(`${activePlayer.name} sent out ${chosen.card.name}!`);
      } else if (activePlayer.activePokemon.energy >= 1) {
        activePlayer.activePokemon.energy -= 1;
        activePlayer.activePokemon.status = null;
        const retreating = activePlayer.activePokemon;
        activePlayer.activePokemon = chosen;
        activePlayer.bench[benchIdx] = retreating;
        activePlayer.isGuarding = false;
        gameState.lastEvent = makeEvent({
          type: 'SUMMON',
          actorId: activePlayer.id,
          targetId: activePlayer.id,
          element: chosenEl,
          label: chosen.card.name,
          subtitle: `Tag-In Swap for ${retreating.card.name}`,
          cardName: chosen.card.name,
          cardImage: chosen.card.images.small,
        });
        gameState.log.push(
          `${activePlayer.name} retreated ${retreating.card.name} for ${chosen.card.name}.`
        );
      }
      break;
    }

    case 'ATTACK': {
      const attacker = activePlayer.activePokemon;
      const defender = opponent.activePokemon;
      if (!attacker || !defender) break;

      if (attacker.status === 'PARALYZED') {
        gameState.log.push(`${attacker.card.name} is Paralyzed and cannot attack this turn!`);
        break;
      }

      const attackIndex = Number(payload.attackIndex ?? 0);
      const attack = attacker.card.attacks?.[attackIndex];
      if (!attack) break;

      const cost = attack.convertedEnergyCost ?? attack.cost?.length ?? 1;
      if (attacker.energy < cost) break;

      const parsedDamage = parseInt(attack.damage?.replace(/\D/g, '') || '', 10);
      let damage = Number.isNaN(parsedDamage) ? 20 : parsedDamage;

      const matchup = getElementMatchup(attacker.card, defender.card);
      damage = Math.max(10, Math.round(damage * matchup.multiplier));
      const isCounter = matchup.status === 'COUNTER';
      const isResisted = matchup.status === 'RESIST';

      const wasBlocked = opponent.isGuarding;
      if (wasBlocked) {
        damage = Math.max(10, Math.floor(damage * 0.5));
        opponent.isGuarding = false;
      }

      defender.currentHp = Math.max(0, defender.currentHp - damage);
      const isKO = defender.currentHp <= 0;

      let statusApplied: StatusCondition | undefined;
      if (!isKO && !defender.status) {
        const candidate = detectStatusCandidate(attack.text || '', matchup.attackerElement);
        if (candidate && (candidate.explicit || Math.random() < 0.32)) {
          const niceName =
            candidate.status === 'BURNED'
              ? 'Burn'
              : candidate.status === 'POISONED'
              ? 'Poison'
              : 'Paralysis';
          const statusFlip = flipCoin(
            `${attack.name} · ${niceName} Check`,
            `${defender.card.name} afflicted with ${niceName}!`,
            `${defender.card.name} resisted ${niceName}!`
          );
          gameState.lastCoinFlip = statusFlip;
          if (statusFlip.result === 'HEADS') {
            defender.status = candidate.status;
            statusApplied = candidate.status;
            gameState.log.push(`Coin Flip HEADS: ${defender.card.name} is now ${candidate.status}!`);
          }
        }
      }

      gameState.lastEvent = makeEvent({
        type: isKO ? 'KO' : 'ATTACK',
        actorId: activePlayer.id,
        targetId: opponent.id,
        element: matchup.attackerElement,
        damage,
        isSuperEffective: isCounter,
        wasBlocked,
        statusApplied,
        label: isKO ? `KO · ${attack.name}!` : attack.name,
        subtitle: `${attacker.card.name} (${matchup.attackerElement}) → ${defender.card.name}`,
        cardName: attacker.card.name,
        cardImage: attacker.card.images.small,
      });

      gameState.log.push(
        `${attacker.card.name} (${matchup.attackerElement}) used ${attack.name} for ${damage} DMG${
          isCounter ? ' (Counter ×1.5!)' : isResisted ? ' (Resisted ×0.75)' : ''
        }${wasBlocked ? ' (Blocked -50%!)' : ''}!`
      );

      if (isKO) {
        opponent.discardPile.push(defender);
        opponent.activePokemon = null;
        gameState.log.push(`${defender.card.name} was Knocked Out!`);

        const prize = activePlayer.prizeCards.pop();
        if (prize) activePlayer.hand.push(prize);

        const opponentHasBench = opponent.bench.some((b) => b !== null);
        if (activePlayer.prizeCards.length === 0 || !opponentHasBench) {
          gameState.log.push(`${activePlayer.name} wins the match!`);
          await finalizeWinner(gameState, activePlayer, opponent);
          break;
        }
      }

      await advanceTurn(gameState, false);
      break;
    }

    case 'END_TURN': {
      await advanceTurn(gameState, true);
      break;
    }
  }
}

export async function GET(req: NextRequest) {
  try {
    const rawRoomId = req.nextUrl.searchParams.get('roomId');
    const clientId = req.nextUrl.searchParams.get('clientId');
    if (!rawRoomId) return NextResponse.json({ message: 'Missing roomId' }, { status: 400 });
    const roomId = rawRoomId.trim().toUpperCase();
    const gameState = await getGame(`tcg-room:${roomId}`);

    if (!gameState) {
      return NextResponse.json(
        { message: 'This stadium has closed or does not exist.', notFound: true },
        { status: 404 }
      );
    }

    const access = await verifyRoomAccess(gameState);
    if (!access.allowed) {
      return NextResponse.json({ message: access.reason, locked: true }, { status: 403 });
    }

    pruneStalePresence(gameState);
    return NextResponse.json({ gameState: sanitizeGameState(gameState, clientId) });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Database read failed';
    return NextResponse.json({ message: detail }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const roomId = String(body.roomId || '').trim().toUpperCase();
    const { action, payload = {}, playerId, clientId } = body;
    if (!roomId) return NextResponse.json({ message: 'Missing roomId' }, { status: 400 });

    const key = `tcg-room:${roomId}`;
    let gameState = await getGame(key);

    if (!gameState) {
      return NextResponse.json(
        { message: 'This stadium has closed or does not exist.', notFound: true },
        { status: 404 }
      );
    }

    const access = await verifyRoomAccess(gameState);
    if (!access.allowed) {
      return NextResponse.json({ message: access.reason, locked: true }, { status: 403 });
    }

    pruneStalePresence(gameState);
    const cid = String(clientId || '');

    if (action === 'LEAVE_ROOM') {
      if (cid) {
        if (gameState.presence) delete gameState.presence[cid];
        gameState.players.forEach((p) => {
          if (!p.isBot && p.occupiedBy === cid) {
            p.occupiedBy = null;
            p.ready = false;
            if (gameState!.status === 'WAITING') {
              p.name = 'Open Slot';
              p.username = undefined;
            }
          }
        });
      }

      if (isRoomEmpty(gameState)) {
        await deleteRoom(roomId);
        try {
          await pusher.trigger(`room-${roomId}`, 'game-update', { deleted: true });
        } catch {}
        return NextResponse.json({ deleted: true });
      }

      await saveGame(key, gameState);
      try {
        await pusher.trigger(`room-${roomId}`, 'game-update', { updatedAt: Date.now() });
      } catch {}
      return NextResponse.json({ gameState: sanitizeGameState(gameState, cid) });
    }

    let shouldBroadcast = true;

    if (action === 'JOIN_PRESENCE') {
      const hadEntry = Boolean(cid && gameState.presence?.[cid]);
      touchPresence(gameState, cid, payload.name, payload.avatar);
      shouldBroadcast = !hadEntry;
    } else if (action === 'CLAIM_SEAT') {
      const requestedSeat = payload.seat as 'player1' | 'player2';
      if (!cid || (requestedSeat !== 'player1' && requestedSeat !== 'player2')) {
        return NextResponse.json({ message: 'Invalid seat claim.' }, { status: 400 });
      }

      const targetSeat = gameState.players.find((p) => p.id === requestedSeat)!;
      const otherSeat = gameState.players.find((p) => p.id !== requestedSeat)!;

      if (targetSeat.occupiedBy && targetSeat.occupiedBy !== cid) {
        return NextResponse.json(
          { message: `${requestedSeat === 'player1' ? 'Player 1' : 'Player 2'} is already taken.` },
          { status: 409 }
        );
      }

      if (!otherSeat.isBot && otherSeat.occupiedBy === cid) {
        otherSeat.occupiedBy = null;
        otherSeat.ready = false;
        otherSeat.name = 'Open Slot';
        otherSeat.username = undefined;
      }

      targetSeat.occupiedBy = cid;
      targetSeat.isBot = false;
      targetSeat.botDifficulty = undefined;
      targetSeat.name = String(payload.name || 'Trainer').slice(0, 20);
      targetSeat.avatar = String(payload.avatar || (requestedSeat === 'player1' ? '🔥' : '💧'));
      targetSeat.username = payload.username || undefined;
      targetSeat.ready = true;
      if (payload.deckId) targetSeat.deckId = String(payload.deckId);
      if (Array.isArray(payload.customPokemon)) {
        targetSeat.customPokemon = payload.customPokemon.map((p: unknown) => String(p)).slice(0, 8);
      }

      if (!gameState.hostName || gameState.hostName === 'Trainer') {
        gameState.hostName = targetSeat.name;
        if (targetSeat.username) gameState.hostUsername = targetSeat.username;
      }

      touchPresence(gameState, cid, targetSeat.name, targetSeat.avatar);
      gameState.log.push(
        `${targetSeat.name} locked in as ${requestedSeat === 'player1' ? 'Player 1' : 'Player 2'}.`
      );
    } else if (action === 'LEAVE_SEAT') {
      gameState.players.forEach((p) => {
        if (!p.isBot && p.occupiedBy === cid) {
          p.occupiedBy = null;
          p.ready = false;
          p.name = 'Open Slot';
          p.username = undefined;
        }
      });
      touchPresence(gameState, cid);
    } else if (action === 'ADD_BOT' && gameState.status === 'WAITING') {
      const diff = String(payload.difficulty || 'GYM_LEADER').toUpperCase() as BotDifficulty;
      const profile = BOT_PROFILES[diff] || BOT_PROFILES.GYM_LEADER;
      const openSeat =
        gameState.players.find((p) => p.id === 'player2' && !p.occupiedBy) ||
        gameState.players.find((p) => !p.occupiedBy);

      if (!openSeat) {
        return NextResponse.json({ message: 'Both seats are already occupied.' }, { status: 409 });
      }

      openSeat.occupiedBy = `bot-${openSeat.id}`;
      openSeat.isBot = true;
      openSeat.botDifficulty = profile.difficulty;
      openSeat.name = profile.name;
      openSeat.avatar = profile.avatar;
      openSeat.username = undefined;
      openSeat.deckId = String(payload.deckId || profile.deckId);
      openSeat.ready = true;

      touchPresence(gameState, cid);
      gameState.log.push(`${profile.name} entered the stadium!`);
    } else if (action === 'REMOVE_BOT' && gameState.status === 'WAITING') {
      gameState.players.forEach((p) => {
        if (p.isBot) {
          p.occupiedBy = null;
          p.isBot = false;
          p.botDifficulty = undefined;
          p.ready = false;
          p.name = 'Open Slot';
          p.avatar = p.id === 'player1' ? '🔥' : '💧';
        }
      });
      touchPresence(gameState, cid);
    } else if (action === 'SET_PLAYER_DECK' && gameState.status === 'WAITING') {
      touchPresence(gameState, cid);
      const targetPlayer = payload.forBot
        ? gameState.players.find((p) => p.isBot)
        : gameState.players.find((p) => !p.isBot && p.occupiedBy === cid);

      if (targetPlayer && payload.deckId) {
        targetPlayer.deckId = String(payload.deckId);
        if (Array.isArray(payload.customPokemon)) {
          targetPlayer.customPokemon = payload.customPokemon
            .map((p: unknown) => String(p))
            .slice(0, 8);
        } else {
          targetPlayer.customPokemon = undefined;
        }
      }
    } else if (action === 'UPDATE_ROOM_SETTINGS' && gameState.status === 'WAITING') {
      touchPresence(gameState, cid);
      if (payload.deckId) gameState.deckId = String(payload.deckId);
      if (Array.isArray(payload.customPokemon)) {
        gameState.customPokemon = payload.customPokemon.map((p: unknown) => String(p)).slice(0, 8);
      }
      if (payload.visibility) {
        const nextVis = String(payload.visibility).toUpperCase() as RoomVisibility;
        if (nextVis === 'FRIENDS_ONLY') {
          const viewer = await getCurrentUser().catch(() => null);
          if (!viewer) {
            return NextResponse.json(
              { message: 'Log in to switch a stadium to Friends Only.' },
              { status: 401 }
            );
          }
          gameState.hostUsername = viewer.username;
          gameState.hostName = viewer.displayName;
        }
        if (nextVis === 'PUBLIC' || nextVis === 'PRIVATE' || nextVis === 'FRIENDS_ONLY') {
          gameState.visibility = nextVis;
        }
      }
    } else if (action === 'START_MATCH' || action === 'SETUP_GAME' || action === 'RESET_GAME') {
      if (payload.deckId) gameState.deckId = String(payload.deckId);
      if (Array.isArray(payload.customPokemon)) {
        gameState.customPokemon = payload.customPokemon.map((p: unknown) => String(p)).slice(0, 8);
      }
      gameState = await dealMatchIntoState(gameState);
      touchPresence(gameState, cid);
    } else if (action === 'VOTE_REMATCH' && gameState.status === 'FINISHED') {
      touchPresence(gameState, cid);
      const mySeat = gameState.players.find((p) => !p.isBot && p.occupiedBy === cid)?.id;
      if (mySeat) {
        const votes = new Set<'player1' | 'player2'>(gameState.rematchVotes || []);
        votes.add(mySeat);
        gameState.rematchVotes = Array.from(votes);

        const humanPlayers = gameState.players.filter((p) => Boolean(p.occupiedBy) && !p.isBot);
        if (humanPlayers.length <= 1 || votes.size >= 2) {
          gameState = await dealMatchIntoState(gameState);
          touchPresence(gameState, cid);
        } else {
          const voterName = gameState.players.find((p) => p.id === mySeat)?.name || 'Player';
          gameState.log.push(`${voterName} requested a Rematch!`);
        }
      }
    } else if (action === 'SYNC_PLAYER') {
      const target =
        gameState.players.find((p) => !p.isBot && cid && p.occupiedBy === cid) ||
        gameState.players.find((p) => !p.isBot && p.id === playerId);
      if (target && target.occupiedBy) {
        if (payload.name) target.name = String(payload.name).slice(0, 20);
        if (payload.avatar) target.avatar = String(payload.avatar);
        if (payload.username !== undefined) target.username = payload.username || undefined;
      }
      touchPresence(gameState, cid, payload.name, payload.avatar);
    } else if (action === 'TIMEOUT_TURN' && gameState.status === 'PLAYING') {
      touchPresence(gameState, cid);
      if (gameState.turnDeadline && Date.now() >= gameState.turnDeadline) {
        const timedOut = gameState.players.find((p) => p.id === gameState!.activePlayerId);
        gameState.log.push(`Turn timer expired for ${timedOut?.name || 'Player'}! Auto-passing.`);
        await advanceTurn(gameState, true);
      } else {
        shouldBroadcast = false;
      }
    } else if (action === 'BOT_STEP' && gameState.status === 'PLAYING') {
      touchPresence(gameState, cid);
      const activePlayer = gameState.players.find((p) => p.id === gameState!.activePlayerId);
      const opponent = gameState.players.find((p) => p.id !== gameState!.activePlayerId);

      if (activePlayer && opponent && activePlayer.isBot) {
        const decision = decideBotAction(gameState);
        await executeTurnAction(gameState, activePlayer, opponent, decision.action, decision.payload);
      } else {
        shouldBroadcast = false;
      }
    } else if (gameState.status === 'PLAYING') {
      touchPresence(gameState, cid);
      const activePlayer = gameState.players.find((p) => p.id === gameState!.activePlayerId);
      const opponent = gameState.players.find((p) => p.id !== gameState!.activePlayerId);
      const verifiedSeat = gameState.players.find((p) => !p.isBot && p.occupiedBy === cid)?.id;

      if (
        activePlayer &&
        opponent &&
        !activePlayer.isBot &&
        (verifiedSeat === activePlayer.id || (!verifiedSeat && activePlayer.id === playerId))
      ) {
        await executeTurnAction(gameState, activePlayer, opponent, action, payload);
      }
    }

    if (gameState.log.length > 40) gameState.log = gameState.log.slice(-40);

    await saveGame(key, gameState);

    if (shouldBroadcast) {
      try {
        await pusher.trigger(`room-${roomId}`, 'game-update', { updatedAt: Date.now() });
      } catch (err) {
        console.error('Pusher trigger warning:', err);
      }
    }

    return NextResponse.json({ gameState: sanitizeGameState(gameState, cid) });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ message: detail }, { status: 500 });
  }
}