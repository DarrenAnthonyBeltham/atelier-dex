'use client';

import { useCallback, useEffect, useRef, useState, FC } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Pusher from 'pusher-js';
import {
  BotDifficulty,
  ChatMessage,
  GameState,
  PublicProfile,
  RoomVisibility,
  SavedDeckSlot,
  TcgCard,
} from '@/types/tcg';
import { GameBoard } from '@/components/GameBoard';
import { BattleLobby } from '@/components/BattleLobby';
import { StadiumLoader } from '@/components/StadiumLoader';
import { TcgCardDetailModal } from '@/components/TcgCardDetailModal';
import { AuthModal } from '@/components/AuthModal';

interface RoomClientProps {
  roomId: string;
}

function readLocalSavedDecks(): SavedDeckSlot[] {
  try {
    const rawSlots = JSON.parse(localStorage.getItem('atelier_saved_decks') || '[]');
    if (Array.isArray(rawSlots) && rawSlots.length > 0) return rawSlots;
    const legacy = JSON.parse(localStorage.getItem('atelier_custom_deck') || '[]');
    if (Array.isArray(legacy) && legacy.length >= 4) {
      return [{ id: 'local-1', name: 'Custom Forge Deck', pokemon: legacy, updatedAt: Date.now() }];
    }
  } catch {}
  return [];
}

const RoomClient: FC<RoomClientProps> = ({ roomId }) => {
  const router = useRouter();
  const normalizedRoomId = roomId.trim().toUpperCase();
  const searchParams = useSearchParams();
  const deckParam = searchParams.get('deck');

  const [clientId, setClientId] = useState('');
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loadingRoom, setLoadingRoom] = useState(true);
  const [roomClosed, setRoomClosed] = useState(false);
  const [lockedMessage, setLockedMessage] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [selectedCard, setSelectedCard] = useState<TcgCard | null>(null);
  const [user, setUser] = useState<PublicProfile | null>(null);
  const [guestName, setGuestName] = useState('Trainer');
  const [guestAvatar, setGuestAvatar] = useState('⚡');
  const [savedDecks, setSavedDecks] = useState<SavedDeckSlot[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const hasLeftRef = useRef(false);

  const activeName = user?.displayName || guestName;
  const activeAvatar = user?.avatar || guestAvatar;

  useEffect(() => {
    let cid = sessionStorage.getItem('atelier_client_id');
    if (!cid) {
      cid =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem('atelier_client_id', cid);
    }
    setClientId(cid);

    const savedName = localStorage.getItem('atelier_guest_name');
    const savedAvatar = localStorage.getItem('atelier_guest_avatar');
    if (savedName) setGuestName(savedName);
    if (savedAvatar) setGuestAvatar(savedAvatar);

    setSavedDecks(readLocalSavedDecks());

    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          if (Array.isArray(d.user.savedDecks) && d.user.savedDecks.length > 0) {
            setSavedDecks(d.user.savedDecks);
          }
        }
      })
      .catch(() => {});
  }, []);

  const myPlayerId: 'player1' | 'player2' | null =
    gameState && clientId
      ? gameState.players.find((p) => !p.isBot && p.occupiedBy === clientId)?.id || null
      : null;

  const fetchState = useCallback(async () => {
    if (!clientId) return;
    try {
      const res = await fetch(
        `/api/game-action?roomId=${encodeURIComponent(normalizedRoomId)}&clientId=${encodeURIComponent(clientId)}`
      );
      const data = await res.json();
      if (res.status === 404 && data.notFound) {
        setRoomClosed(true);
        setGameState(null);
        return;
      }
      if (res.status === 403 && data.locked) {
        setLockedMessage(data.message || 'This stadium is Friends Only.');
        return;
      }
      if (!res.ok) {
        setErrorMsg(data.message || `Error ${res.status}`);
        return;
      }
      setRoomClosed(false);
      setLockedMessage(null);
      setErrorMsg(null);
      if (data.gameState) setGameState(data.gameState);
    } catch (error) {
      console.error('Failed to fetch game state:', error);
    } finally {
      setLoadingRoom(false);
    }
  }, [normalizedRoomId, clientId]);

  const fetchChat = useCallback(async () => {
    try {
      const res = await fetch(`/api/room-chat?roomId=${encodeURIComponent(normalizedRoomId)}`);
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data.messages || []);
      }
    } catch {}
  }, [normalizedRoomId]);

  const sendAction = useCallback(
    async (action: string, payload: Record<string, unknown> = {}, silent = false) => {
      if (!silent) {
        setIsBusy(true);
        setErrorMsg(null);
      }
      try {
        const res = await fetch('/api/game-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: normalizedRoomId,
            action,
            payload,
            playerId: myPlayerId,
            clientId,
          }),
        });
        const data = await res.json();
        if (res.status === 404 && data.notFound) {
          setRoomClosed(true);
          return;
        }
        if (!res.ok) {
          if (!silent) setErrorMsg(data.message || `Error ${res.status}`);
          return;
        }
        if (data.deleted) {
          setRoomClosed(true);
          return;
        }
        if (data.gameState) setGameState(data.gameState);
      } catch (err) {
        if (!silent) setErrorMsg(err instanceof Error ? err.message : 'Network error');
      } finally {
        if (!silent) setIsBusy(false);
      }
    },
    [normalizedRoomId, myPlayerId, clientId]
  );

  useEffect(() => {
    if (!clientId) return;
    fetchState();
    fetchChat();

    const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
    const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

    let pusher: Pusher | null = null;
    if (pusherKey && pusherCluster) {
      pusher = new Pusher(pusherKey, { cluster: pusherCluster });
      const channel = pusher.subscribe(`room-${normalizedRoomId}`);
      channel.bind('game-update', (evt?: { deleted?: boolean }) => {
        if (evt?.deleted) {
          setRoomClosed(true);
          setGameState(null);
        } else {
          fetchState();
        }
      });
      channel.bind('chat-message', (msg: ChatMessage) => {
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      });
    }

    const pollInterval = setInterval(fetchState, 25000);
    return () => {
      clearInterval(pollInterval);
      if (pusher) {
        pusher.unsubscribe(`room-${normalizedRoomId}`);
        pusher.disconnect();
      }
    };
  }, [normalizedRoomId, clientId, fetchState, fetchChat]);

  useEffect(() => {
    if (!clientId || roomClosed || lockedMessage) return;

    const ping = () => {
      sendAction('JOIN_PRESENCE', { name: activeName, avatar: activeAvatar }, true);
    };

    ping();
    const hb = setInterval(ping, 25000);

    const notifyLeave = () => {
      if (hasLeftRef.current) return;
      hasLeftRef.current = true;
      const body = JSON.stringify({
        roomId: normalizedRoomId,
        action: 'LEAVE_ROOM',
        clientId,
      });
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/game-action', new Blob([body], { type: 'application/json' }));
      }
    };

    window.addEventListener('pagehide', notifyLeave);
    window.addEventListener('beforeunload', notifyLeave);

    return () => {
      clearInterval(hb);
      window.removeEventListener('pagehide', notifyLeave);
      window.removeEventListener('beforeunload', notifyLeave);
    };
  }, [clientId, roomClosed, lockedMessage, activeName, activeAvatar, normalizedRoomId, sendAction]);

  useEffect(() => {
    if (myPlayerId && gameState) {
      sendAction(
        'SYNC_PLAYER',
        { name: activeName, avatar: activeAvatar, username: user?.username || null },
        true
      );
    }
  }, [myPlayerId, activeName, activeAvatar, user?.username]);

  const activeTurnPlayer = gameState?.players.find((p) => p.id === gameState.activePlayerId);
  const isBotsTurn = Boolean(
    gameState?.status === 'PLAYING' && activeTurnPlayer?.isBot && myPlayerId
  );

  useEffect(() => {
    if (!isBotsTurn) return;
    const delay = gameState?.turn === 1 && !gameState?.lastEvent ? 2200 : 1050;
    const timer = setTimeout(() => {
      sendAction('BOT_STEP', {}, true);
    }, delay);
    return () => clearTimeout(timer);
  }, [
    isBotsTurn,
    gameState?.turn,
    gameState?.activePlayerId,
    gameState?.lastEvent?.id,
    gameState?.energyAttachedThisTurn,
    sendAction,
  ]);

  const handleLeaveStadium = async () => {
    hasLeftRef.current = true;
    await sendAction('LEAVE_ROOM', {}, true);
    router.push('/');
  };

  const handleClaimSeat = async (seat: 'player1' | 'player2') => {
    await sendAction('CLAIM_SEAT', {
      seat,
      name: activeName,
      avatar: activeAvatar,
      username: user?.username || null,
    });
  };

  const handleSetPlayerDeck = async (
    deckId: string,
    customPokemon?: string[],
    forBot = false
  ) => {
    await sendAction('SET_PLAYER_DECK', { deckId, customPokemon, forBot });
  };

  const handleAddBot = async (difficulty: BotDifficulty) => {
    await sendAction('ADD_BOT', { difficulty });
  };

  const handleRemoveBot = async () => {
    await sendAction('REMOVE_BOT');
  };

  const handleUpdateSettings = async (settings: {
    visibility?: RoomVisibility;
    deckId?: string;
    customPokemon?: string[];
  }) => {
    await sendAction('UPDATE_ROOM_SETTINGS', settings);
  };

  const handleStartMatch = async () => {
    await sendAction('START_MATCH', {
      deckId: gameState?.deckId || deckParam || undefined,
    });
  };

  const playerCount = gameState
    ? gameState.players.filter((p) => Boolean(p.occupiedBy)).length
    : 0;
  const spectatorCount = gameState
    ? Object.values(gameState.presence || {}).filter((p) => p.role === 'spectator').length
    : 0;

  return (
    <main className="min-h-screen bg-[#070B14] text-white p-4 md:p-6">
      <TcgCardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
      <AuthModal
        isOpen={authOpen}
        onClose={() => {
          setAuthOpen(false);
          if (lockedMessage) fetchState();
        }}
        user={user}
        guestName={guestName}
        guestAvatar={guestAvatar}
        onUserChange={(next) => {
          setUser(next);
          if (next?.savedDecks && next.savedDecks.length > 0) {
            setSavedDecks(next.savedDecks);
          }
        }}
        onGuestChange={(name, avatar) => {
          setGuestName(name);
          setGuestAvatar(avatar);
          localStorage.setItem('atelier_guest_name', name);
          localStorage.setItem('atelier_guest_avatar', avatar);
        }}
      />

      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 mb-5">
        <button
          type="button"
          onClick={handleLeaveStadium}
          className="text-lg font-black uppercase tracking-wider text-white hover:text-[#FFCB05] cursor-pointer"
        >
          ← Leave Stadium
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {gameState && (
            <>
              <span className="bg-[#0D1426] border border-white/10 px-3 py-1.5 rounded-lg text-xs font-black text-emerald-400">
                {playerCount}/2 Players
              </span>
              {spectatorCount > 0 && (
                <span className="bg-purple-500/15 border border-purple-400/40 px-3 py-1.5 rounded-lg text-xs font-black text-purple-200">
                  {spectatorCount} Watching
                </span>
              )}
            </>
          )}

          <button
            onClick={() => setAuthOpen(true)}
            className="bg-[#0D1426] hover:bg-[#15203B] border border-[#FFCB05]/45 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span>{activeAvatar}</span>
            <span>{activeName}</span>
            {user && <span className="text-[#FFCB05]">({user.elo} ELO)</span>}
            <span className="text-slate-400">✎</span>
          </button>

          <button
            onClick={() => {
              navigator.clipboard.writeText(normalizedRoomId);
              setCopiedType('code');
              setTimeout(() => setCopiedType(null), 2000);
            }}
            className="bg-[#0D1426] hover:bg-[#15203B] border border-white/15 px-3 py-1.5 rounded-lg font-mono text-xs font-black tracking-widest text-[#FFCB05] cursor-pointer"
          >
            {normalizedRoomId} {copiedType === 'code' ? '✓' : '📋'}
          </button>

          <button
            onClick={() => {
              navigator.clipboard.writeText(`${window.location.origin}/room/${normalizedRoomId}`);
              setCopiedType('link');
              setTimeout(() => setCopiedType(null), 2000);
            }}
            className="bg-[#2A75BB] hover:bg-[#3585D1] px-3 py-1.5 rounded-lg text-xs font-black text-white cursor-pointer"
          >
            {copiedType === 'link' ? '✓ Copied!' : 'Copy Invite Link'}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="max-w-4xl mx-auto mb-4 bg-rose-950/90 border border-rose-500 text-rose-200 px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {loadingRoom ? (
        <StadiumLoader title={`Entering Stadium ${normalizedRoomId}`} />
      ) : roomClosed ? (
        <div className="max-w-md mx-auto mt-16 bg-[#0B1222] border border-white/15 rounded-3xl p-8 text-center shadow-2xl">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-slate-400 mb-2">
            Stadium Closed
          </p>
          <h2 className="text-2xl font-black text-white mb-3">Lobby No Longer Active</h2>
          <p className="text-sm text-slate-400 mb-6">
            Room <span className="font-mono text-[#FFCB05]">{normalizedRoomId}</span> was automatically removed because all players left.
          </p>
          <Link
            href="/"
            className="inline-block w-full py-3.5 rounded-xl bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] font-black uppercase text-xs"
          >
            Return to Stadium Browser
          </Link>
        </div>
      ) : lockedMessage ? (
        <div className="max-w-md mx-auto mt-16 bg-[#0B1222] border border-[#FFCB05]/50 rounded-3xl p-8 text-center shadow-2xl">
          <p className="text-[11px] font-black uppercase tracking-[0.25em] text-[#FFCB05] mb-2">
            Access Restricted
          </p>
          <h2 className="text-2xl font-black text-white mb-3">Friends Only Stadium</h2>
          <p className="text-sm text-slate-400 mb-6">{lockedMessage}</p>
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => setAuthOpen(true)}
              className="w-full py-3 rounded-xl bg-[#FFCB05] text-[#070B14] font-black uppercase text-xs cursor-pointer"
            >
              Open Trainer Profile / Friends
            </button>
            <Link
              href="/"
              className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-xs"
            >
              Return to Lobby
            </Link>
          </div>
        </div>
      ) : !gameState ? (
        <StadiumLoader title="Initializing Arena" />
      ) : gameState.status === 'WAITING' ? (
        <BattleLobby
          gameState={gameState}
          clientId={clientId}
          mySeat={myPlayerId}
          activeName={activeName}
          activeAvatar={activeAvatar}
          savedDecks={savedDecks}
          chatMessages={chatMessages}
          isBusy={isBusy}
          onClaimSeat={handleClaimSeat}
          onLeaveSeat={() => sendAction('LEAVE_SEAT')}
          onSetPlayerDeck={handleSetPlayerDeck}
          onAddBot={handleAddBot}
          onRemoveBot={handleRemoveBot}
          onUpdateSettings={handleUpdateSettings}
          onStartMatch={handleStartMatch}
          onOpenAuth={() => setAuthOpen(true)}
        />
      ) : (
        <div className="space-y-4">
          {!myPlayerId && playerCount < 2 && (
            <div className="max-w-7xl mx-auto bg-[#0B1222] border border-[#FFCB05]/45 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-200">
                You are currently <strong className="text-purple-300">Spectating</strong>. A challenger seat is open:
              </span>
              <div className="flex items-center gap-2">
                {!gameState.players[0].occupiedBy && (
                  <button
                    disabled={isBusy}
                    onClick={() => handleClaimSeat('player1')}
                    className="px-4 py-2 rounded-lg bg-[#E3350D] hover:bg-[#F0441C] text-white text-xs font-black uppercase cursor-pointer"
                  >
                    Join as Player 1
                  </button>
                )}
                {!gameState.players[1].occupiedBy && (
                  <button
                    disabled={isBusy}
                    onClick={() => handleClaimSeat('player2')}
                    className="px-4 py-2 rounded-lg bg-[#2A75BB] hover:bg-[#3585D1] text-white text-xs font-black uppercase cursor-pointer"
                  >
                    Join as Player 2
                  </button>
                )}
              </div>
            </div>
          )}

          <GameBoard
            gameState={gameState}
            myPlayerId={myPlayerId}
            isSpectator={!myPlayerId}
            spectatorCount={spectatorCount}
            roomId={normalizedRoomId}
            chatMessages={chatMessages}
            myDisplayName={activeName}
            myAvatar={activeAvatar}
            onAction={sendAction}
            onInspectCard={(card) => setSelectedCard(card)}
            isBusy={isBusy}
          />
        </div>
      )}
    </main>
  );
};

export default RoomClient;