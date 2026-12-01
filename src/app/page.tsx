'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { overpoweredPokemon, topDecks } from '@/lib/metaData';
import {
  BotDifficulty,
  LobbySummary,
  PublicProfile,
  RoomVisibility,
  SavedDeckSlot,
  TcgCard,
} from '@/types/tcg';
import { TcgCardDetailModal } from '@/components/TcgCardDetailModal';
import { AuthModal } from '@/components/AuthModal';
import { FeaturedCardsCarousel } from '@/components/FeaturedCardsCarousel';
import { PokemonSpotlight } from '@/components/PokemonSpotlight';
import { BattleElement, ELEMENT_MATRIX } from '@/lib/elements';
import { BOT_PROFILES } from '@/lib/botEngine';

const TYPE_PILL_STYLES: Record<BattleElement, { bg: string; dot: string; ring: string }> = {
  Fire: { bg: 'bg-[#E3350D]/15 text-[#FF7A59] border-[#E3350D]/40', dot: 'bg-[#E3350D]', ring: 'ring-[#E3350D]' },
  Water: { bg: 'bg-[#2A75BB]/20 text-[#60B4FF] border-[#2A75BB]/50', dot: 'bg-[#38BDF8]', ring: 'ring-[#38BDF8]' },
  Grass: { bg: 'bg-[#16A34A]/15 text-[#4ADE80] border-[#16A34A]/45', dot: 'bg-[#22C55E]', ring: 'ring-[#22C55E]' },
  Lightning: { bg: 'bg-[#FFCB05]/15 text-[#FFCB05] border-[#FFCB05]/45', dot: 'bg-[#FFCB05]', ring: 'ring-[#FFCB05]' },
  Wind: { bg: 'bg-[#06B6D4]/15 text-[#67E8F9] border-[#06B6D4]/45', dot: 'bg-[#22D3EE]', ring: 'ring-[#22D3EE]' },
  Psychic: { bg: 'bg-[#C026D3]/15 text-[#E879F9] border-[#C026D3]/45', dot: 'bg-[#D946EF]', ring: 'ring-[#D946EF]' },
  Fighting: { bg: 'bg-[#C2410C]/20 text-[#FB923C] border-[#C2410C]/50', dot: 'bg-[#EA580C]', ring: 'ring-[#EA580C]' },
  Darkness: { bg: 'bg-[#6D28D9]/20 text-[#C4B5FD] border-[#7C3AED]/45', dot: 'bg-[#8B5CF6]', ring: 'ring-[#8B5CF6]' },
  Metal: { bg: 'bg-[#64748B]/20 text-[#CBD5E1] border-[#94A3B8]/40', dot: 'bg-[#94A3B8]', ring: 'ring-[#94A3B8]' },
  Dragon: { bg: 'bg-[#D97706]/20 text-[#FCD34D] border-[#F59E0B]/45', dot: 'bg-[#F59E0B]', ring: 'ring-[#F59E0B]' },
};

const ALL_ELEMENTS = Object.keys(ELEMENT_MATRIX) as BattleElement[];
const BOT_TIERS: BotDifficulty[] = ['ROOKIE', 'GYM_LEADER', 'CHAMPION'];

const PokeballMark = ({ className = 'w-6 h-6' }: { className?: string }) => (
  <svg viewBox="0 0 100 100" fill="none" className={className} aria-hidden="true">
    <path d="M50 6A44 44 0 0 1 94 50H66A16 16 0 0 0 34 50H6A44 44 0 0 1 50 6Z" fill="#E3350D" />
    <path d="M6 50H34A16 16 0 0 0 66 50H94A44 44 0 0 1 6 50Z" fill="#F8FAFC" />
    <circle cx="50" cy="50" r="44" stroke="currentColor" strokeWidth="6" />
    <line x1="6" y1="50" x2="34" y2="50" stroke="currentColor" strokeWidth="6" />
    <line x1="66" y1="50" x2="94" y2="50" stroke="currentColor" strokeWidth="6" />
    <circle cx="50" cy="50" r="14" fill="#0B1120" stroke="currentColor" strokeWidth="6" />
    <circle cx="50" cy="50" r="6" fill="#F8FAFC" />
  </svg>
);

const PokeballWatermark = ({ className = '' }: { className?: string }) => (
  <svg viewBox="0 0 200 200" fill="none" className={className} aria-hidden="true">
    <circle cx="100" cy="100" r="90" stroke="currentColor" strokeWidth="10" />
    <line x1="10" y1="100" x2="68" y2="100" stroke="currentColor" strokeWidth="10" />
    <line x1="132" y1="100" x2="190" y2="100" stroke="currentColor" strokeWidth="10" />
    <circle cx="100" cy="100" r="30" stroke="currentColor" strokeWidth="10" />
    <circle cx="100" cy="100" r="12" fill="currentColor" />
  </svg>
);

function readLocalSlots(): SavedDeckSlot[] {
  try {
    const slots = JSON.parse(localStorage.getItem('atelier_saved_decks') || '[]');
    if (Array.isArray(slots) && slots.length > 0) return slots;
    const legacy = JSON.parse(localStorage.getItem('atelier_custom_deck') || '[]');
    if (Array.isArray(legacy) && legacy.length >= 4) {
      return [{ id: 'local-1', name: 'Custom Forge Deck', pokemon: legacy, updatedAt: Date.now() }];
    }
  } catch {}
  return [];
}

export default function HomePage() {
  const router = useRouter();
  const [roomId, setRoomId] = useState('');
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [activeRooms, setActiveRooms] = useState<LobbySummary[]>([]);

  const [featuredCards, setFeaturedCards] = useState<TcgCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<TcgCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedElement, setSelectedElement] = useState<BattleElement>('Fire');

  const [user, setUser] = useState<PublicProfile | null>(null);
  const [guestName, setGuestName] = useState('Trainer');
  const [guestAvatar, setGuestAvatar] = useState('⚡');
  const [authOpen, setAuthOpen] = useState(false);
  const [savedDecks, setSavedDecks] = useState<SavedDeckSlot[]>([]);

  const fetchActiveRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = await res.json();
        setActiveRooms(data.rooms || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const savedName = localStorage.getItem('atelier_guest_name');
    const savedAvatar = localStorage.getItem('atelier_guest_avatar');
    if (savedName) setGuestName(savedName);
    if (savedAvatar) setGuestAvatar(savedAvatar);

    setSavedDecks(readLocalSlots());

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

    fetchActiveRooms();
    const roomTimer = setInterval(fetchActiveRooms, 15000);

    const fetchAllCards = async () => {
      try {
        const res = await fetch(
          `/api/cards?names=${encodeURIComponent(overpoweredPokemon.join(','))}`
        );
        if (!res.ok) return;
        const data = await res.json();
        setFeaturedCards(data.cards || []);
      } catch (err) {
        console.error('Failed to fetch card data for homepage', err);
      } finally {
        setLoading(false);
      }
    };

    fetchAllCards();
    return () => clearInterval(roomTimer);
  }, [fetchActiveRooms]);

  const activeName = user?.displayName || guestName;
  const activeAvatar = user?.avatar || guestAvatar;

  const createAndJoinRoom = async (options?: {
    deckId?: string;
    customPokemon?: string[];
    botDifficulty?: BotDifficulty;
  }) => {
    setCreatingRoom(true);
    setRoomError(null);
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visibility,
          deckId: options?.deckId || topDecks[0].id,
          customPokemon: options?.customPokemon,
          botDifficulty: options?.botDifficulty,
          hostName: activeName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRoomError(data.message || 'Could not create room.');
        if (res.status === 401) setAuthOpen(true);
        return;
      }
      router.push(`/room/${data.roomId}`);
    } catch {
      setRoomError('Network error creating room.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const joinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = roomId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (cleaned) {
      router.push(`/room/${cleaned}`);
    }
  };

  const activeElementMeta = ELEMENT_MATRIX[selectedElement];

  return (
    <main className="relative min-h-screen bg-[#070B14] text-slate-100 overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />
      <div className="pointer-events-none fixed -top-48 -right-48 w-[540px] h-[540px] text-[#E3350D]/[0.06]">
        <PokeballWatermark className="w-full h-full rotate-12" />
      </div>
      <div className="pointer-events-none fixed -bottom-56 -left-56 w-[560px] h-[560px] text-[#2A75BB]/[0.07]">
        <PokeballWatermark className="w-full h-full -rotate-12" />
      </div>

      <TcgCardDetailModal card={selectedCard} onClose={() => setSelectedCard(null)} />
      <AuthModal
        isOpen={authOpen}
        onClose={() => {
          setAuthOpen(false);
          fetchActiveRooms();
        }}
        user={user}
        guestName={guestName}
        guestAvatar={guestAvatar}
        onUserChange={(next) => {
          setUser(next);
          if (next?.savedDecks && next.savedDecks.length > 0) setSavedDecks(next.savedDecks);
        }}
        onGuestChange={(name, avatar) => {
          setGuestName(name);
          setGuestAvatar(avatar);
          localStorage.setItem('atelier_guest_name', name);
          localStorage.setItem('atelier_guest_avatar', avatar);
        }}
      />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070B14]/88 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 group min-w-0 shrink-0">
            <PokeballMark className="w-7 h-7 sm:w-8 sm:h-8 text-[#070B14] transition-transform duration-300 group-hover:rotate-45 shrink-0" />
            <div className="leading-none">
              <span className="block text-sm sm:text-lg font-black tracking-wider uppercase text-white whitespace-nowrap">
                Atelier<span className="text-[#FFCB05]">Dex</span>
              </span>
              <span className="hidden sm:block text-[9px] font-bold tracking-[0.26em] uppercase text-slate-400 mt-0.5 whitespace-nowrap">
                Pokémon TCG Stadium
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/leaderboard"
              aria-label="Ranked Leaderboard"
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-lg bg-[#11182B] hover:bg-[#18223C] border border-white/10 hover:border-[#FFCB05]/60 text-xs font-extrabold tracking-wide text-slate-200 hover:text-[#FFCB05] transition-all whitespace-nowrap"
            >
              <span>🏆</span>
              <span className="hidden sm:inline">Ranked</span>
            </Link>

            <Link
              href="/deck-builder"
              aria-label="Deck Forge"
              className="inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-lg bg-[#11182B] hover:bg-[#18223C] border border-white/10 hover:border-[#FFCB05]/60 text-xs font-extrabold tracking-wide text-slate-200 hover:text-[#FFCB05] transition-all whitespace-nowrap"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4 h-4 shrink-0">
                <rect x="4" y="4" width="12" height="16" rx="2" />
                <path d="M16 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9" />
              </svg>
              <span className="hidden sm:inline">Deck Forge</span>
            </Link>

            <button
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-2 pl-1.5 pr-2.5 sm:pl-2 sm:pr-3 py-1 rounded-lg bg-[#11182B] hover:bg-[#18223C] border border-white/15 hover:border-[#FFCB05]/70 transition-all cursor-pointer"
            >
              <span className="w-7 h-7 rounded-md bg-[#070B14] border border-white/10 flex items-center justify-center text-sm shrink-0">
                {activeAvatar}
              </span>
              <div className="text-left leading-tight max-w-[78px] sm:max-w-none">
                <span className="block text-xs font-extrabold text-white truncate">{activeName}</span>
                {user ? (
                  <span className="block text-[10px] font-bold text-[#FFCB05] truncate">
                    {user.elo} ELO
                  </span>
                ) : (
                  <span className="block text-[10px] font-semibold text-sky-400 truncate">
                    Sign In
                  </span>
                )}
              </div>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-6 pt-6 sm:pt-8 pb-20 space-y-12 sm:space-y-14">
        <section className="relative rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#0F172A] via-[#0B1222] to-[#080D1A] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB]" />

          <div className="relative p-5 sm:p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <PokeballWatermark className="pointer-events-none absolute -right-12 -bottom-16 w-72 h-72 text-white/[0.03]" />

            <div className="lg:col-span-7 space-y-5 min-w-0">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#E3350D]/15 border border-[#E3350D]/40 text-[#FF7A59] text-[10px] sm:text-[11px] font-black uppercase tracking-[0.16em]">
                <span className="w-2 h-2 rounded-full bg-[#E3350D] animate-pulse shrink-0" />
                Live 1v1 & Solo AI Ranked Stadium
              </div>

              <div>
                <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.02] uppercase">
                  Enter The <span className="text-[#FFCB05]">Battle</span> Arena
                </h1>
                <p className="text-slate-400 mt-3 text-sm md:text-base max-w-xl leading-relaxed">
                  Command official TCG cards with 3D elemental VFX, status conditions, 3D coin flips, independent decks, server-side anti-cheat, and global ELO rankings.
                </p>
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Room Privacy:
                  </span>
                  {(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE'] as RoomVisibility[]).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => {
                        setVisibility(v);
                        setRoomError(null);
                      }}
                      className={`px-2.5 sm:px-3 py-1 rounded-lg text-[10px] sm:text-[11px] font-black uppercase tracking-wider border transition-all cursor-pointer whitespace-nowrap ${
                        visibility === v
                          ? v === 'PUBLIC'
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                            : v === 'FRIENDS_ONLY'
                            ? 'bg-[#FFCB05] text-[#070B14] border-[#FFCB05]'
                            : 'bg-slate-600 text-white border-slate-500'
                          : 'bg-[#070B14] text-slate-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {v === 'PUBLIC' ? 'Public' : v === 'FRIENDS_ONLY' ? 'Friends Only' : 'Private'}
                    </button>
                  ))}
                </div>

                {roomError && <p className="text-xs font-bold text-rose-400">{roomError}</p>}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full">
                  <button
                    disabled={creatingRoom}
                    onClick={() => createAndJoinRoom()}
                    className="inline-flex items-center justify-center gap-2.5 px-6 sm:px-7 py-3.5 sm:py-4 rounded-xl bg-[#E3350D] hover:bg-[#F0441C] text-white font-black uppercase tracking-wider text-sm border-b-4 border-[#991B1B] active:border-b-0 active:translate-y-1 transition-all shadow-[0_12px_32px_rgba(227,53,13,0.35)] cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <PokeballMark className="w-5 h-5 text-[#991B1B] shrink-0" />
                    {creatingRoom ? 'Allocating...' : 'Create 5-Letter Room'}
                  </button>

                  <form onSubmit={joinRoom} className="flex w-full min-w-0 flex-1 gap-2 sm:max-w-md">
                    <input
                      type="text"
                      value={roomId}
                      onChange={(e) => setRoomId(e.target.value.toUpperCase())}
                      placeholder="5-LETTER CODE"
                      maxLength={5}
                      className="min-w-0 w-full flex-1 px-3.5 sm:px-4 py-3.5 rounded-xl bg-[#070B14] border border-white/15 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FFCB05] font-mono font-bold tracking-[0.14em] sm:tracking-[0.22em] uppercase text-sm"
                    />
                    <button
                      type="submit"
                      className="px-4 sm:px-5 py-3.5 rounded-xl bg-[#2A75BB] hover:bg-[#3585D1] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#1B4D7E] active:border-b-0 active:translate-y-1 transition-all cursor-pointer shrink-0"
                    >
                      Join
                    </button>
                  </form>
                </div>

                <div className="pt-2 border-t border-white/10">
                  <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-purple-300 mb-2">
                    Instant Solo vs AI Gym Leader
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {BOT_TIERS.map((tier) => {
                      const prof = BOT_PROFILES[tier];
                      return (
                        <button
                          key={tier}
                          type="button"
                          disabled={creatingRoom}
                          onClick={() => createAndJoinRoom({ botDifficulty: tier })}
                          className="p-3 sm:p-2.5 rounded-xl bg-[#070B14]/90 hover:bg-purple-600/20 border border-white/10 hover:border-purple-400/60 flex sm:block items-center justify-between gap-2 text-left transition-all cursor-pointer disabled:opacity-50"
                        >
                          <div className="flex items-center gap-2 text-xs font-black text-white">
                            <span>{prof.avatar}</span>
                            <span>
                              {tier === 'ROOKIE'
                                ? 'Rookie'
                                : tier === 'GYM_LEADER'
                                ? 'Gym Leader'
                                : 'Champion'}
                            </span>
                          </div>
                          <span className="block text-[10px] text-slate-400 truncate sm:mt-0.5">
                            {prof.name.replace(' AI', '')}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#070B14]/85 border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3 gap-2">
                <div>
                  <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-[#FFCB05]">
                    Tactical Type Chart
                  </span>
                  <h2 className="text-sm font-black text-white mt-0.5">
                    Elemental Matchup Checker
                  </h2>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded bg-white/5 border border-white/10 text-slate-300 whitespace-nowrap">
                  1.5× Counter
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {ALL_ELEMENTS.map((el) => {
                  const style = TYPE_PILL_STYLES[el];
                  const isActive = selectedElement === el;
                  return (
                    <button
                      key={el}
                      type="button"
                      onClick={() => setSelectedElement(el)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-bold transition-all cursor-pointer ${
                        style.bg
                      } ${isActive ? `ring-2 ${style.ring} scale-105 brightness-125` : 'opacity-70 hover:opacity-100'}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                      {el}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div className="rounded-xl bg-[#0D1426] border border-emerald-500/25 p-3">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-emerald-400 mb-2">
                    Strong Against (1.5×)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeElementMeta.counters.map((target) => (
                      <span
                        key={target}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${TYPE_PILL_STYLES[target].bg}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${TYPE_PILL_STYLES[target].dot}`} />
                        {target}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl bg-[#0D1426] border border-sky-500/25 p-3">
                  <span className="block text-[10px] font-black uppercase tracking-wider text-sky-400 mb-2">
                    Resists (0.75×)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {activeElementMeta.resists.map((target) => (
                      <span
                        key={target}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border ${TYPE_PILL_STYLES[target].bg}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${TYPE_PILL_STYLES[target].dot}`} />
                        {target}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-emerald-400">
                Active Multiplayer Lobbies
              </span>
              <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
                Live Open Stadiums
              </h2>
            </div>
            <button
              type="button"
              onClick={fetchActiveRooms}
              className="text-xs font-black uppercase tracking-wider text-slate-300 hover:text-[#FFCB05] cursor-pointer"
            >
              Refresh ↻
            </button>
          </div>

          {activeRooms.length === 0 ? (
            <div className="rounded-2xl bg-[#0B1222] border border-white/10 p-6 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-slate-400">
                No public lobbies open right now. Create a Public room above or battle an AI Gym Leader solo.
              </p>
              <button
                onClick={() => createAndJoinRoom()}
                className="px-4 py-2 rounded-lg bg-[#FFCB05] text-[#070B14] text-xs font-black uppercase cursor-pointer"
              >
                Host First Room
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {activeRooms.map((room) => {
                const deckName =
                  room.deckId === 'custom'
                    ? 'Custom League Deck'
                    : topDecks.find((d) => d.id === room.deckId)?.name || 'Kanto Classics';
                const isFull = room.playerCount >= room.maxPlayers;

                return (
                  <div
                    key={room.roomId}
                    className="rounded-2xl bg-[#0D1426] border border-white/10 hover:border-[#FFCB05]/60 p-4 flex flex-col justify-between gap-3 transition-all"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-base font-black tracking-[0.22em] text-[#FFCB05]">
                        {room.roomId}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded ${
                            room.visibility === 'FRIENDS_ONLY'
                              ? 'bg-[#FFCB05]/20 text-[#FFCB05]'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {room.visibility === 'FRIENDS_ONLY' ? 'Friends' : 'Public'}
                        </span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded ${
                            isFull
                              ? 'bg-purple-500/20 text-purple-200'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {room.playerCount}/{room.maxPlayers}
                        </span>
                        {room.spectatorCount > 0 && (
                          <span className="text-[10px] font-black px-2 py-0.5 rounded bg-white/10 text-slate-200">
                            {room.spectatorCount} 👁
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-slate-400">
                      Host: <strong className="text-white">{room.hostName}</strong> · {deckName}
                    </div>

                    <button
                      onClick={() => router.push(`/room/${room.roomId}`)}
                      className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer ${
                        isFull
                          ? 'bg-purple-600 hover:bg-purple-500 text-white'
                          : 'bg-[#2A75BB] hover:bg-[#3585D1] text-white'
                      }`}
                    >
                      {isFull ? 'Watch Live (Spectate) →' : 'Enter Stadium →'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-sky-400">
                3D Pokédex & Illustrator Dossier
              </span>
              <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
                Random Pokémon Discovery
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-400">
              Powered by Three.js, GSAP, PokéAPI & TCGdex
            </span>
          </div>
          <PokemonSpotlight />
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-2 mb-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-[#FFCB05]">
                Collector Spotlight
              </span>
              <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
                Featured Meta Cards
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-400">
              Drag or click side cards · Click center to inspect
            </span>
          </div>

          {loading ? (
            <div className="h-[460px] rounded-3xl bg-[#0D1426] border border-white/10 animate-pulse flex items-center justify-center">
              <div className="w-60 h-80 rounded-2xl bg-slate-800/70" />
            </div>
          ) : (
            <FeaturedCardsCarousel
              cards={featuredCards}
              onSelectCard={(card) => setSelectedCard(card)}
            />
          )}
        </section>

        <section>
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <span className="text-[10px] font-black uppercase tracking-[0.22em] text-[#E3350D]">
                Ready-To-Play Builds
              </span>
              <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white mt-0.5">
                Starter & League Decks
              </h2>
            </div>
            <Link
              href="/deck-builder"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] text-xs font-black uppercase tracking-wider transition-colors"
            >
              Build Custom Deck
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-3.5 h-3.5">
                <path d="M5 12h14M13 5l7 7-7 7" />
              </svg>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {savedDecks.map((slot) => (
              <button
                key={slot.id}
                onClick={() =>
                  createAndJoinRoom({ deckId: 'custom', customPokemon: slot.pokemon })
                }
                className="relative overflow-hidden text-left group rounded-2xl bg-gradient-to-br from-[#1A1A0B] via-[#11182B] to-[#0B1120] border-2 border-[#FFCB05]/75 hover:border-[#FFCB05] p-5 transition-all duration-300 hover:-translate-y-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.5)] cursor-pointer flex flex-col justify-between"
              >
                <PokeballWatermark className="pointer-events-none absolute -right-8 -bottom-8 w-36 h-36 text-[#FFCB05]/[0.08] transition-transform duration-500 group-hover:rotate-45" />
                <div>
                  <span className="inline-block px-2 py-0.5 rounded bg-[#FFCB05] text-[#070B14] text-[10px] font-black uppercase tracking-wider mb-3">
                    Saved Forge Slot
                  </span>
                  <h3 className="text-lg font-black uppercase tracking-tight text-white">
                    {slot.name}
                  </h3>
                  <div className="flex flex-wrap gap-1.5 mt-3">
                    {slot.pokemon.slice(0, 4).map((mon) => (
                      <span
                        key={mon}
                        className="text-[10px] font-bold capitalize px-2 py-0.5 rounded-md bg-[#070B14] text-slate-200 border border-[#FFCB05]/30"
                      >
                        {mon}
                      </span>
                    ))}
                    {slot.pokemon.length > 4 && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-[#070B14] text-[#FFCB05]">
                        +{slot.pokemon.length - 4}
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-black uppercase tracking-wider text-[#FFCB05]">
                  <span>Deploy Custom Deck</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </button>
            ))}

            {topDecks.map((deck, idx) => (
              <button
                key={deck.id}
                onClick={() => createAndJoinRoom({ deckId: deck.id })}
                className="relative overflow-hidden text-left group rounded-2xl bg-[#0D1426] hover:bg-[#111B33] border border-white/10 hover:border-white/25 transition-all duration-300 hover:-translate-y-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.45)] cursor-pointer flex flex-col justify-between"
              >
                <div className={`h-2 w-full bg-gradient-to-r ${deck.themeColor}`} />
                <PokeballWatermark className="pointer-events-none absolute -right-8 -bottom-8 w-36 h-36 text-white/[0.04] transition-transform duration-500 group-hover:rotate-45" />

                <div className="p-5 flex-1 flex flex-col justify-between relative z-10">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                        DECK #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
                          {deck.playstyle}
                        </span>
                        <span
                          className={`text-[9px] font-black uppercase px-2 py-0.5 rounded border ${
                            deck.difficulty === 'Pro'
                              ? 'bg-rose-500/15 border-rose-400/40 text-rose-300'
                              : deck.difficulty === 'Intermediate'
                              ? 'bg-[#FFCB05]/15 border-[#FFCB05]/40 text-[#FFCB05]'
                              : 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          }`}
                        >
                          {deck.difficulty}
                        </span>
                      </div>
                    </div>
                    <h3 className="text-lg font-black uppercase tracking-tight text-white group-hover:text-[#FFCB05] transition-colors">
                      {deck.name}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                      {deck.description}
                    </p>
                  </div>

                  <div className="mt-4">
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {deck.pokemon.slice(0, 4).map((mon) => (
                        <span
                          key={mon}
                          className="text-[10px] font-bold capitalize px-2 py-0.5 rounded-md bg-[#070B14] text-slate-200 border border-white/10"
                        >
                          {mon.replace('-', ' ')}
                        </span>
                      ))}
                      {deck.pokemon.length > 4 && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-[#070B14] text-[#FFCB05] border border-[#FFCB05]/25">
                          +{deck.pokemon.length - 4}
                        </span>
                      )}
                    </div>

                    <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[11px] font-black uppercase tracking-wider text-slate-300 group-hover:text-white">
                      <span>Launch With Deck</span>
                      <span className="text-[#FFCB05] transition-transform group-hover:translate-x-1">→</span>
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}