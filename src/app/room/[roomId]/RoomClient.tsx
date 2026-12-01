'use client';

import { useCallback, useEffect, useState, FC } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Pusher from 'pusher-js';
import { ChatMessage, GameState, PublicProfile, TcgCard } from '@/types/tcg';
import { GameBoard } from '@/components/GameBoard';
import { TcgCardDetailModal } from '@/components/TcgCardDetailModal';
import { AuthModal } from '@/components/AuthModal';
import { topDecks } from '@/lib/metaData';

interface RoomClientProps {
  roomId: string;
}

const RoomClient: FC<RoomClientProps> = ({ roomId }) => {
  const normalizedRoomId = roomId.trim().toUpperCase();
  const searchParams = useSearchParams();
  const initialParam = searchParams.get('player');
  const [selectedDeck, setSelectedDeck] = useState(searchParams.get('deck') || topDecks[0].id);

  const [myPlayerId, setMyPlayerId] = useState<'player1' | 'player2' | null>(
    initialParam === '1' ? 'player1' : initialParam === '2' ? 'player2' : null
  );
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [selectedCard, setSelectedCard] = useState<TcgCard | null>(null);
  const [user, setUser] = useState<PublicProfile | null>(null);
  const [guestName, setGuestName] = useState('Trainer');
  const [guestAvatar, setGuestAvatar] = useState('⚡');
  const [customPokemon, setCustomPokemon] = useState<string[]>([]);
  const [authOpen, setAuthOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  const activeName = user?.displayName || guestName;
  const activeAvatar = user?.avatar || guestAvatar;

  // Load saved guest identity, custom deck, and logged-in Trainer account
  useEffect(() => {
    const savedName = localStorage.getItem('atelier_guest_name');
    const savedAvatar = localStorage.getItem('atelier_guest_avatar');
    if (savedName) setGuestName(savedName);
    if (savedAvatar) setGuestAvatar(savedAvatar);

    try {
      const localDeck = JSON.parse(localStorage.getItem('atelier_custom_deck') || '[]');
      if (Array.isArray(localDeck) && localDeck.length >= 4) {
        setCustomPokemon(localDeck);
      }
    } catch {}

    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          if (d.user.customDeck?.length >= 4) {
            setCustomPokemon(d.user.customDeck);
          }
        }
      })
      .catch(() => {});
  }, []);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/game-action?roomId=${encodeURIComponent(normalizedRoomId)}`);
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.message || `Error ${res.status}`);
        return;
      }
      setErrorMsg(null);
      if (data.gameState) setGameState(data.gameState);
    } catch (error) {
      console.error('Failed to fetch game state:', error);
    }
  }, [normalizedRoomId]);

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
    async (
      action: string,
      payload: Record<string, unknown> = {},
      overridePlayerId?: 'player1' | 'player2'
    ) => {
      setIsBusy(true);
      setErrorMsg(null);
      try {
        // Automatically attach deck choice on setup / rematch
        const enrichedPayload =
          action === 'SETUP_GAME' || action === 'RESET_GAME'
            ? {
                deckId: selectedDeck,
                customPokemon: selectedDeck === 'custom' ? customPokemon : undefined,
                ...payload,
              }
            : payload;

        const res = await fetch('/api/game-action', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roomId: normalizedRoomId,
            action,
            payload: enrichedPayload,
            playerId: overridePlayerId ?? myPlayerId,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setErrorMsg(data.message || `Error ${res.status}`);
          return;
        }
        if (data.gameState) setGameState(data.gameState);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Network error');
      } finally {
        setIsBusy(false);
      }
    },
    [normalizedRoomId, myPlayerId, selectedDeck, customPokemon]
  );

  // Realtime sync via Pusher + backup poll
  useEffect(() => {
    fetchState();
    fetchChat();

    const pusherKey = process.env.NEXT_PUBLIC_PUSHER_KEY;
    const pusherCluster = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;

    let pusher: Pusher | null = null;
    if (pusherKey && pusherCluster) {
      pusher = new Pusher(pusherKey, { cluster: pusherCluster });
      const channel = pusher.subscribe(`room-${normalizedRoomId}`);
      channel.bind('game-update', () => fetchState());
      channel.bind('chat-message', (msg: ChatMessage) => {
        setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      });
    }

    const pollInterval = setInterval(fetchState, 4000);
    return () => {
      clearInterval(pollInterval);
      if (pusher) {
        pusher.unsubscribe(`room-${normalizedRoomId}`);
        pusher.disconnect();
      }
    };
  }, [normalizedRoomId, fetchState, fetchChat]);

  // Keep player's display name, avatar & username synced in the match
  useEffect(() => {
    if (myPlayerId && gameState) {
      sendAction('SYNC_PLAYER', {
        name: activeName,
        avatar: activeAvatar,
        username: user?.username || null,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPlayerId, activeName, activeAvatar, user?.username]);

  const handleJoinSeat = async (seat: 'player1' | 'player2') => {
    setMyPlayerId(seat);
    if (!gameState) {
      await sendAction('SETUP_GAME', {}, seat);
    }
    await sendAction(
      'SYNC_PLAYER',
      { name: activeName, avatar: activeAvatar, username: user?.username || null },
      seat
    );
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white p-4 md:p-6">
      <TcgCardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        user={user}
        guestName={guestName}
        guestAvatar={guestAvatar}
        onUserChange={(next) => {
          setUser(next);
          if (next?.customDeck && next.customDeck.length >= 4) {
            setCustomPokemon(next.customDeck);
          }
        }}
        onGuestChange={(name, avatar) => {
          setGuestName(name);
          setGuestAvatar(avatar);
          localStorage.setItem('atelier_guest_name', name);
          localStorage.setItem('atelier_guest_avatar', avatar);
        }}
      />

      {/* Top Bar */}
      <header className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 mb-4">
        <Link href="/" className="text-xl font-black text-amber-400 hover:text-amber-300">
          ← Atelier Dex Arena
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAuthOpen(true)}
            className="bg-slate-900 hover:bg-slate-800 border border-amber-400/50 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span>{activeAvatar}</span>
            <span>{activeName}</span>
            {user && <span className="text-amber-300">({user.wins}W)</span>}
            <span className="text-slate-400">✎</span>
          </button>

          <button
            onClick={() => {
              navigator.clipboard.writeText(normalizedRoomId);
              setCopiedType('code');
              setTimeout(() => setCopiedType(null), 2000);
            }}
            className="bg-slate-800 hover:bg-slate-700 border border-slate-600 px-3 py-1.5 rounded-lg font-mono text-xs font-bold text-amber-300 cursor-pointer"
          >
            {normalizedRoomId} {copiedType === 'code' ? '✓' : '📋'}
          </button>

          <button
            onClick={() => {
              const opp = myPlayerId === 'player2' ? '1' : '2';
              navigator.clipboard.writeText(
                `${window.location.origin}/room/${normalizedRoomId}?player=${opp}`
              );
              setCopiedType('link');
              setTimeout(() => setCopiedType(null), 2000);
            }}
            className="bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 rounded-lg text-xs font-bold text-white cursor-pointer"
          >
            {copiedType === 'link' ? '✓ Copied!' : '🔗 Invite Friend'}
          </button>
        </div>
      </header>

      {errorMsg && (
        <div className="max-w-3xl mx-auto mb-4 bg-rose-950 border border-rose-500 text-rose-200 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
          <span>
            <strong>Error:</strong> {errorMsg}
          </span>
          <button onClick={() => setErrorMsg(null)} className="text-xs underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Lobby / Seat Selection */}
      {!myPlayerId ? (
        <div className="max-w-lg mx-auto mt-10 bg-slate-900 border border-slate-700 rounded-2xl p-6 md:p-8 text-center shadow-2xl">
          <h1 className="text-2xl font-black text-white mb-2">Enter Battle Room</h1>
          <p className="text-xs text-slate-400 mb-6">
            Playing as{' '}
            <strong className="text-amber-300">
              {activeAvatar} {activeName}
            </strong>
            <button
              onClick={() => setAuthOpen(true)}
              className="underline text-sky-400 ml-1.5 cursor-pointer"
            >
              (Change / Login)
            </button>
          </p>

          {!gameState && (
            <div className="mb-6 text-left">
              <label className="block text-xs font-bold uppercase text-slate-400 mb-2">
                Select Match Deck Theme
              </label>
              <div className="grid grid-cols-2 gap-2">
                {customPokemon.length >= 4 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDeck('custom')}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer col-span-2 ${
                      selectedDeck === 'custom'
                        ? 'bg-amber-400/20 border-amber-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    <div className="text-xs font-black text-amber-300">★ Custom Forge Deck</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {customPokemon.join(', ')}
                    </div>
                  </button>
                )}

                {topDecks.map((deck) => (
                  <button
                    key={deck.id}
                    type="button"
                    onClick={() => setSelectedDeck(deck.id)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedDeck === deck.id
                        ? 'bg-amber-400/15 border-amber-400 text-white'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div
                      className={`h-1 w-8 rounded-full bg-gradient-to-r ${deck.themeColor} mb-1.5`}
                    />
                    <div className="text-xs font-bold">{deck.name}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <button
              disabled={isBusy}
              onClick={() => handleJoinSeat('player1')}
              className="py-4 rounded-xl bg-gradient-to-b from-rose-500 to-red-600 font-black hover:brightness-110 shadow-lg cursor-pointer disabled:opacity-50"
            >
              {isBusy ? 'Starting...' : 'Join as Player 1'}
            </button>
            <button
              disabled={isBusy}
              onClick={() => handleJoinSeat('player2')}
              className="py-4 rounded-xl bg-gradient-to-b from-sky-500 to-blue-600 font-black hover:brightness-110 shadow-lg cursor-pointer disabled:opacity-50"
            >
              {isBusy ? 'Joining...' : 'Join as Player 2'}
            </button>
          </div>
        </div>
      ) : !gameState ? (
        <div className="text-center mt-20">
          <p className="text-slate-300 mb-4">{isBusy ? 'Building decks...' : 'Ready to battle.'}</p>
          <button
            disabled={isBusy}
            onClick={() => sendAction('SETUP_GAME')}
            className="bg-amber-400 text-slate-950 font-black px-8 py-3 rounded-full cursor-pointer disabled:opacity-50"
          >
            Start Battle
          </button>
        </div>
      ) : (
        <GameBoard
          gameState={gameState}
          myPlayerId={myPlayerId}
          roomId={normalizedRoomId}
          chatMessages={chatMessages}
          myDisplayName={activeName}
          myAvatar={activeAvatar}
          onAction={sendAction}
          onInspectCard={(card) => setSelectedCard(card)}
          isBusy={isBusy}
        />
      )}
    </main>
  );
};

export default RoomClient;