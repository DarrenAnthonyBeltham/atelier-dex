import { NextRequest, NextResponse } from 'next/server';
import Pusher from 'pusher';
import crypto from 'crypto';
import { BattleEvent, CardInstance, GameState, PlayerState, TcgCard } from '@/types/tcg';
import { getCardData, getTrainerCardArt } from '@/lib/tcgData';
import { topDecks, TRAINER_CARDS } from '@/lib/metaData';
import { getGame, saveGame } from '@/lib/redis';
import { recordMatchResult } from '@/lib/auth';
import { getElementMatchup, resolveCardElement } from '@/lib/elements';

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID!,
  key: process.env.PUSHER_KEY!,
  secret: process.env.PUSHER_SECRET!,
  cluster: process.env.PUSHER_CLUSTER!,
  useTLS: true,
});

const TRAINER_ART_QUERIES: Record<string, string[]> = {
  HEAL_40: ['Hyper Potion', 'Potion'],
  DRAW_2: ["Professor's Research", 'Professor Oak'],
  ENERGY_TURBO: ['Double Turbo Energy', 'Energy Switch'],
  BOSS_ORDERS: ["Boss's Orders", 'Lysandre'],
};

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

async function getHydratedTrainers(): Promise<TcgCard[]> {
  return Promise.all(
    TRAINER_CARDS.map(async (trainer) => {
      const queries = TRAINER_ART_QUERIES[trainer.trainerEffect || ''] || [trainer.name];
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

async function createNewGame(
  roomId: string,
  deckId?: string,
  existingPlayers?: [PlayerState, PlayerState],
  customPokemon?: string[]
): Promise<GameState> {
  const chosenDeck = topDecks.find((d) => d.id === deckId) || topDecks[0];
  const isCustom =
    deckId === 'custom' && Array.isArray(customPokemon) && customPokemon.length >= 4;
  const pokemonNames = isCustom ? customPokemon.slice(0, 8) : chosenDeck.pokemon;
  const deckLabel = isCustom ? 'Custom Forge Deck' : chosenDeck.name;

  const [fetched, hydratedTrainers] = await Promise.all([
    Promise.all(pokemonNames.map((name) => getCardData(name).catch(() => null))),
    getHydratedTrainers(),
  ]);

  const pool = fetched.filter((c): c is TcgCard => Boolean(c));
  const pokemonPool = pool.length > 0 ? pool : FALLBACK_CARDS;

  const buildDeck = (): CardInstance[] => {
    const monCards = Array.from({ length: 22 }, (_, i) =>
      toInstance(pokemonPool[i % pokemonPool.length])
    );
    const trainerCards = Array.from({ length: 8 }, (_, i) =>
      toInstance(hydratedTrainers[i % hydratedTrainers.length])
    );
    return shuffle([...monCards, ...trainerCards]);
  };

  const drawOpening = (deck: CardInstance[]) => {
    const mons = deck.filter((c) => c.card.cardKind !== 'TRAINER');
    const hand: CardInstance[] = [];
    for (let i = 0; i < 2 && mons.length > 0; i++) {
      const pick = mons[i];
      const idx = deck.findIndex((c) => c.instanceId === pick.instanceId);
      if (idx !== -1) hand.push(...deck.splice(idx, 1));
    }
    hand.push(...deck.splice(0, 3));
    return hand;
  };

  const deck1 = buildDeck();
  const deck2 = buildDeck();

  const makePlayer = (
    id: 'player1' | 'player2',
    fallbackName: string,
    fallbackAvatar: string,
    deck: CardInstance[],
    prev?: PlayerState
  ): PlayerState => ({
    id,
    name: prev?.name || fallbackName,
    username: prev?.username,
    avatar: prev?.avatar || fallbackAvatar,
    isGuarding: false,
    hand: drawOpening(deck),
    prizeCards: deck.splice(0, 3),
    deck,
    activePokemon: null,
    bench: Array(5).fill(null),
    discardPile: [],
  });

  return {
    gameId: roomId,
    status: 'PLAYING',
    winnerId: null,
    statsRecorded: false,
    players: [
      makePlayer('player1', 'Player 1', '🔥', deck1, existingPlayers?.[0]),
      makePlayer('player2', 'Player 2', '💧', deck2, existingPlayers?.[1]),
    ],
    activePlayerId: 'player1',
    turn: 1,
    energyAttachedThisTurn: false,
    lastEvent: null,
    log: [`Match started (${deckLabel})! Player 1 goes first.`],
  };
}

async function finalizeWinner(gameState: GameState, winner: PlayerState, loser: PlayerState) {
  gameState.status = 'FINISHED';
  gameState.winnerId = winner.id;
  if (!gameState.statsRecorded) {
    gameState.statsRecorded = true;
    await recordMatchResult(winner.username, winner.name, loser.username, loser.name);
  }
}

async function advanceTurn(gameState: GameState) {
  const currentPlayer = gameState.players.find((p) => p.id === gameState.activePlayerId)!;
  const nextPlayer = gameState.players.find((p) => p.id !== gameState.activePlayerId)!;
  gameState.activePlayerId = nextPlayer.id;
  gameState.turn += 1;
  gameState.energyAttachedThisTurn = false;
  nextPlayer.isGuarding = false;

  if (nextPlayer.deck.length > 0) {
    const drawn = nextPlayer.deck.shift()!;
    nextPlayer.hand.push(drawn);
    gameState.log.push(`Turn ${gameState.turn}: ${nextPlayer.name} drew a card.`);
  } else {
    gameState.log.push(`${nextPlayer.name} decked out! 🏆 ${currentPlayer.name} wins!`);
    await finalizeWinner(gameState, currentPlayer, nextPlayer);
  }
}

export async function GET(req: NextRequest) {
  try {
    const rawRoomId = req.nextUrl.searchParams.get('roomId');
    if (!rawRoomId) return NextResponse.json({ message: 'Missing roomId' }, { status: 400 });
    const roomId = rawRoomId.trim().toUpperCase();
    const gameState = await getGame(`tcg-room:${roomId}`);
    return NextResponse.json({ gameState: gameState || null });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Database read failed';
    return NextResponse.json({ message: detail }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const roomId = String(body.roomId || '').trim().toUpperCase();
    const { action, payload = {}, playerId } = body;
    if (!roomId) return NextResponse.json({ message: 'Missing roomId' }, { status: 400 });

    const key = `tcg-room:${roomId}`;
    let gameState = await getGame(key);

    if (action === 'SETUP_GAME' && !gameState) {
      gameState = await createNewGame(roomId, payload?.deckId, undefined, payload?.customPokemon);
    } else if (action === 'RESET_GAME') {
      gameState = await createNewGame(
        roomId,
        payload?.deckId,
        gameState?.players,
        payload?.customPokemon
      );
    }

    if (!gameState) {
      return NextResponse.json({ message: 'Game not found' }, { status: 404 });
    }

    if (action === 'SYNC_PLAYER' && (playerId === 'player1' || playerId === 'player2')) {
      const target = gameState.players.find((p) => p.id === playerId);
      if (target) {
        if (payload.name) target.name = String(payload.name).slice(0, 20);
        if (payload.avatar) target.avatar = String(payload.avatar);
        if (payload.username !== undefined) target.username = payload.username || undefined;
      }
    }

    if (gameState.status === 'PLAYING') {
      const activePlayer = gameState.players.find((p) => p.id === gameState!.activePlayerId);
      const opponent = gameState.players.find((p) => p.id !== gameState!.activePlayerId);

      if (activePlayer && opponent && activePlayer.id === playerId) {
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
                    gameState.lastEvent = makeEvent({
                      type: 'HEAL',
                      actorId: activePlayer.id,
                      targetId: activePlayer.id,
                      element: 'Grass',
                      label: picked.card.name,
                      subtitle: `+40 HP to ${activePlayer.activePokemon.card.name}`,
                      cardName: picked.card.name,
                      cardImage: picked.card.images.small,
                    });
                    gameState.log.push(`${activePlayer.name} used Hyper Potion (+40 HP)!`);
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
                  const oppBenchIdx = opponent.bench.findIndex((b) => b !== null);
                  if (oppBenchIdx !== -1) {
                    const pulled = opponent.bench[oppBenchIdx]!;
                    opponent.bench[oppBenchIdx] = opponent.activePokemon;
                    opponent.activePokemon = pulled;
                    opponent.isGuarding = false;
                    gameState.lastEvent = makeEvent({
                      type: 'TRAINER',
                      actorId: activePlayer.id,
                      targetId: opponent.id,
                      element: 'Darkness',
                      label: picked.card.name,
                      subtitle: `Forced ${pulled.card.name} to Active!`,
                      cardName: picked.card.name,
                      cardImage: picked.card.images.small,
                    });
                    gameState.log.push(
                      `${activePlayer.name} used Boss's Orders to drag in ${pulled.card.name}!`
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
              `${activePlayer.name}'s ${activePlayer.activePokemon.card.name} raised a 3D Guard Shield (-50% DMG)!`
            );
            await advanceTurn(gameState);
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

            const attack = attacker.card.attacks?.[payload.attackIndex];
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

            gameState.lastEvent = makeEvent({
              type: isKO ? 'KO' : 'ATTACK',
              actorId: activePlayer.id,
              targetId: opponent.id,
              element: matchup.attackerElement,
              damage,
              isSuperEffective: isCounter,
              wasBlocked,
              label: isKO ? `KO • ${attack.name}!` : attack.name,
              subtitle: `${attacker.card.name} (${matchup.attackerElement}) → ${defender.card.name}`,
              cardName: attacker.card.name,
              cardImage: attacker.card.images.small,
            });

            gameState.log.push(
              `${attacker.card.name} (${matchup.attackerElement}) used ${attack.name} for ${damage} DMG${
                isCounter ? ' (Elemental Counter ×1.5!)' : isResisted ? ' (Resisted ×0.75)' : ''
              }${wasBlocked ? ' (Blocked -50%!)' : ''}!`
            );

            if (isKO) {
              opponent.discardPile.push(defender);
              opponent.activePokemon = null;
              gameState.log.push(`💥 ${defender.card.name} was Knocked Out!`);

              const prize = activePlayer.prizeCards.pop();
              if (prize) activePlayer.hand.push(prize);

              const opponentHasBench = opponent.bench.some((b) => b !== null);
              if (activePlayer.prizeCards.length === 0 || !opponentHasBench) {
                gameState.log.push(`🏆 ${activePlayer.name} wins the match!`);
                await finalizeWinner(gameState, activePlayer, opponent);
                break;
              }
            }

            await advanceTurn(gameState);
            break;
          }

          case 'END_TURN': {
            await advanceTurn(gameState);
            break;
          }
        }
      }
    }

    if (gameState.log.length > 35) gameState.log = gameState.log.slice(-35);

    await saveGame(key, gameState);

    try {
      await pusher.trigger(`room-${roomId}`, 'game-update', { updatedAt: Date.now() });
    } catch (err) {
      console.error('Pusher trigger warning:', err);
    }

    return NextResponse.json({ gameState });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Server error';
    return NextResponse.json({ message: detail }, { status: 500 });
  }
}