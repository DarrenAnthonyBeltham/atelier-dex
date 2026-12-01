import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import {
  deleteRoom,
  getActiveRoomIds,
  getGame,
  registerActiveRoom,
  roomExists,
  saveGame,
} from '@/lib/redis';
import { getCurrentUser, getUserByUsername } from '@/lib/auth';
import { BotDifficulty, GameState, LobbySummary, RoomVisibility } from '@/types/tcg';
import { topDecks } from '@/lib/metaData';
import { BOT_PROFILES } from '@/lib/botEngine';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const STALE_PRESENCE_MS = 65_000;
const NEW_ROOM_GRACE_MS = 20_000;

function generateFiveLetterCode(): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += LETTERS[crypto.randomInt(0, LETTERS.length)];
  }
  return code;
}

async function allocateUniqueRoomCode(): Promise<string> {
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = generateFiveLetterCode();
    const exists = await roomExists(candidate);
    if (!exists) return candidate;
  }
  throw new Error('Unable to allocate a unique 5-letter room code.');
}

function pruneStalePresence(state: GameState): boolean {
  const now = Date.now();
  const presence = state.presence || {};
  let changed = false;

  for (const [cid, entry] of Object.entries(presence)) {
    if (now - entry.lastSeen > STALE_PRESENCE_MS) {
      delete presence[cid];
      changed = true;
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
  return changed;
}

export async function GET() {
  try {
    const [roomIds, viewer] = await Promise.all([
      getActiveRoomIds(),
      getCurrentUser().catch(() => null),
    ]);

    const now = Date.now();
    const lobbies: LobbySummary[] = [];

    await Promise.all(
      roomIds.map(async (id) => {
        const state = await getGame(`tcg-room:${id}`);
        if (!state || state.status === 'FINISHED') {
          await deleteRoom(id);
          return;
        }

        const pruned = pruneStalePresence(state);
        const liveEntries = Object.values(state.presence || {});
        const occupiedSeats = state.players.filter((p) => Boolean(p.occupiedBy)).length;
        const pastGrace = now - (state.createdAt || 0) > NEW_ROOM_GRACE_MS;

        if (pastGrace && liveEntries.length === 0) {
          await deleteRoom(id);
          return;
        }

        if (pruned) {
          await saveGame(`tcg-room:${id}`, state);
        }

        if (state.visibility === 'PRIVATE') return;

        if (state.visibility === 'FRIENDS_ONLY') {
          if (!viewer || !state.hostUsername) return;
          if (viewer.username !== state.hostUsername) {
            const host = await getUserByUsername(state.hostUsername);
            if (!host || !(host.friends || []).includes(viewer.username)) return;
          }
        }

        const spectatorCount = liveEntries.filter((e) => e.role === 'spectator').length;

        lobbies.push({
          roomId: state.gameId,
          visibility: state.visibility || 'PUBLIC',
          status: state.status,
          hostName: state.hostName || 'Trainer',
          hostUsername: state.hostUsername,
          deckId: state.deckId || topDecks[0].id,
          playerCount: occupiedSeats,
          spectatorCount,
          hasBot: state.players.some((p) => Boolean(p.isBot)),
          maxPlayers: 2,
          createdAt: state.createdAt || now,
        });
      })
    );

    lobbies.sort((a, b) => b.createdAt - a.createdAt);

    return NextResponse.json({ rooms: lobbies.slice(0, 12) });
  } catch (error) {
    console.error('GET /api/rooms error:', error);
    return NextResponse.json({ rooms: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const currentUser = await getCurrentUser().catch(() => null);

    const rawVis = String(body.visibility || 'PUBLIC').toUpperCase();
    const visibility: RoomVisibility =
      rawVis === 'PRIVATE' || rawVis === 'FRIENDS_ONLY' ? rawVis : 'PUBLIC';

    if (visibility === 'FRIENDS_ONLY' && !currentUser) {
      return NextResponse.json(
        { message: 'Log in to a Trainer account to host a Friends Only stadium.' },
        { status: 401 }
      );
    }

    const deckId = String(body.deckId || topDecks[0].id);
    const customPokemon = Array.isArray(body.customPokemon)
      ? body.customPokemon.map((p: unknown) => String(p)).slice(0, 8)
      : undefined;

    const rawBot = String(body.botDifficulty || '').toUpperCase();
    const botDifficulty: BotDifficulty | null =
      rawBot === 'ROOKIE' || rawBot === 'GYM_LEADER' || rawBot === 'CHAMPION'
        ? (rawBot as BotDifficulty)
        : null;
    const botProfile = botDifficulty ? BOT_PROFILES[botDifficulty] : null;

    const hostName =
      currentUser?.displayName ||
      String(body.hostName || 'Trainer').trim().slice(0, 20) ||
      'Trainer';
    const roomId = await allocateUniqueRoomCode();

    const lobbyState: GameState = {
      gameId: roomId,
      status: 'WAITING',
      visibility: botProfile ? 'PRIVATE' : visibility,
      hostName,
      hostUsername: currentUser?.username,
      deckId,
      customPokemon,
      createdAt: Date.now(),
      presence: {},
      rematchVotes: [],
      lastCoinFlip: null,
      winnerId: null,
      statsRecorded: false,
      players: [
        {
          id: 'player1',
          name: 'Open Slot',
          avatar: '🔥',
          occupiedBy: null,
          isBot: false,
          deckId,
          customPokemon,
          ready: false,
          isGuarding: false,
          hand: [],
          prizeCards: [],
          deck: [],
          activePokemon: null,
          bench: Array(5).fill(null),
          discardPile: [],
        },
        botProfile
          ? {
              id: 'player2',
              name: botProfile.name,
              avatar: botProfile.avatar,
              occupiedBy: 'bot-player2',
              isBot: true,
              botDifficulty: botProfile.difficulty,
              deckId: botProfile.deckId,
              ready: true,
              isGuarding: false,
              hand: [],
              prizeCards: [],
              deck: [],
              activePokemon: null,
              bench: Array(5).fill(null),
              discardPile: [],
            }
          : {
              id: 'player2',
              name: 'Open Slot',
              avatar: '💧',
              occupiedBy: null,
              isBot: false,
              deckId,
              ready: false,
              isGuarding: false,
              hand: [],
              prizeCards: [],
              deck: [],
              activePokemon: null,
              bench: Array(5).fill(null),
              discardPile: [],
            },
      ],
      activePlayerId: 'player1',
      turn: 1,
      energyAttachedThisTurn: false,
      lastEvent: null,
      log: [
        botProfile
          ? `Solo Stadium ${roomId} opened vs ${botProfile.name}.`
          : `Stadium ${roomId} created (${visibility.replace('_', ' ')}). Waiting for challengers.`,
      ],
    };

    await saveGame(`tcg-room:${roomId}`, lobbyState);
    await registerActiveRoom(roomId);

    return NextResponse.json({ roomId, gameState: lobbyState });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'Failed to create room';
    return NextResponse.json({ message: detail }, { status: 500 });
  }
}