'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { overpoweredPokemon, topDecks } from '@/lib/metaData';
import { PublicProfile, TcgCard } from '@/types/tcg';
import { TcgCardDetailModal } from '@/components/TcgCardDetailModal';
import { AuthModal } from '@/components/AuthModal';
import { FeaturedCardsCarousel } from '@/components/FeaturedCardsCarousel';
import { BattleElement, ELEMENT_MATRIX } from '@/lib/elements';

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

export default function HomePage() {
  const router = useRouter();
  const [roomId, setRoomId] = useState('');
  const [featuredCards, setFeaturedCards] = useState<TcgCard[]>([]);
  const [selectedCard, setSelectedCard] = useState<TcgCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedElement, setSelectedElement] = useState<BattleElement>('Fire');

  const [user, setUser] = useState<PublicProfile | null>(null);
  const [guestName, setGuestName] = useState('Trainer');
  const [guestAvatar, setGuestAvatar] = useState('⚡');
  const [authOpen, setAuthOpen] = useState(false);
  const [hasCustomDeck, setHasCustomDeck] = useState(false);

  useEffect(() => {
    const savedName = localStorage.getItem('atelier_guest_name');
    const savedAvatar = localStorage.getItem('atelier_guest_avatar');
    if (savedName) setGuestName(savedName);
    if (savedAvatar) setGuestAvatar(savedAvatar);

    try {
      const localDeck = JSON.parse(localStorage.getItem('atelier_custom_deck') || '[]');
      if (Array.isArray(localDeck) && localDeck.length >= 4) setHasCustomDeck(true);
    } catch {}

    fetch('/api/auth')
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          if (d.user.customDeck?.length >= 4) setHasCustomDeck(true);
        }
      })
      .catch(() => {});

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
  }, []);

  const createAndJoinRoom = (deckId?: string) => {
    const newRoomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    const query = deckId ? `?deck=${encodeURIComponent(deckId)}` : '';
    router.push(`/room/${newRoomId}${query}`);
  };

  const joinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (roomId.trim()) {
      router.push(`/room/${roomId.trim().toUpperCase()}`);
    }
  };

  const activeName = user?.displayName || guestName;
  const activeAvatar = user?.avatar || guestAvatar;
  const totalMatches = user ? user.wins + user.losses : 0;
  const winRate = totalMatches > 0 && user ? Math.round((user.wins / totalMatches) * 100) : 0;
  const activeElementMeta = ELEMENT_MATRIX[selectedElement];

  return (
    <main className="relative min-h-screen bg-[#070B14] text-slate-100 overflow-x-hidden">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        style={{
          backgroundImage:
            'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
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
        onClose={() => setAuthOpen(false)}
        user={user}
        guestName={guestName}
        guestAvatar={guestAvatar}
        onUserChange={(next) => {
          setUser(next);
          if (next?.customDeck && next.customDeck.length >= 4) setHasCustomDeck(true);
        }}
        onGuestChange={(name, avatar) => {
          setGuestName(name);
          setGuestAvatar(avatar);
          localStorage.setItem('atelier_guest_name', name);
          localStorage.setItem('atelier_guest_avatar', avatar);
        }}
      />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070B14]/85 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-4 md:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3 group">
            <PokeballMark className="w-8 h-8 text-[#070B14] transition-transform duration-300 group-hover:rotate-45" />
            <div className="leading-none">
              <span className="block text-base md:text-lg font-black tracking-wider uppercase text-white">
                Atelier<span className="text-[#FFCB05]">Dex</span>
              </span>
              <span className="block text-[9px] font-bold tracking-[0.26em] uppercase text-slate-400 mt-0.5">
                Pokémon TCG Stadium
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/deck-builder"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#11182B] hover:bg-[#18223C] border border-white/10 hover:border-[#FFCB05]/60 text-xs font-extrabold tracking-wide text-slate-200 hover:text-[#FFCB05] transition-all"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className="w-4 h-4">
                <rect x="4" y="4" width="12" height="16" rx="2" />
                <path d="M16 7h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9" />
              </svg>
              <span className="hidden sm:inline">Deck Forge</span>
            </Link>

            <button
              onClick={() => setAuthOpen(true)}
              className="inline-flex items-center gap-2.5 pl-2.5 pr-3.5 py-1.5 rounded-lg bg-[#11182B] hover:bg-[#18223C] border border-white/15 hover:border-[#FFCB05]/70 transition-all cursor-pointer"
            >
              <span className="w-7 h-7 rounded-md bg-[#070B14] border border-white/10 flex items-center justify-center text-sm">
                {activeAvatar}
              </span>
              <div className="text-left leading-tight">
                <span className="block text-xs font-extrabold text-white">{activeName}</span>
                {user ? (
                  <span className="block text-[10px] font-bold text-[#FFCB05]">
                    {user.wins}W-{user.losses}L · {winRate}%
                  </span>
                ) : (
                  <span className="block text-[10px] font-semibold text-sky-400">
                    Trainer Card
                  </span>
                )}
              </div>
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-6xl mx-auto px-4 md:px-6 pt-8 pb-20 space-y-14">
        <section className="relative rounded-3xl overflow-hidden border border-white/10 bg-gradient-to-br from-[#0F172A] via-[#0B1222] to-[#080D1A] shadow-[0_24px_80px_rgba(0,0,0,0.65)]">
          <div className="h-1.5 w-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB]" />

          <div className="relative p-6 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <PokeballWatermark className="pointer-events-none absolute -right-12 -bottom-16 w-72 h-72 text-white/[0.03]" />

            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-[#E3350D]/15 border border-[#E3350D]/40 text-[#FF7A59] text-[11px] font-black uppercase tracking-[0.18em]">
                <span className="w-2 h-2 rounded-full bg-[#E3350D] animate-pulse" />
                Live 1v1 Multiplayer Stadium
              </div>

              <div>
                <h1 className="text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-[1.02] uppercase">
                  Enter The <span className="text-[#FFCB05]">Battle</span> Arena
                </h1>
                <p className="text-slate-400 mt-4 text-sm md:text-base max-w-xl leading-relaxed">
                  Command official TCG cards in real-time duels with 3D elemental attacks, Aegis Guard shields, Trainer items, and live room chat. Claim 3 Prize Cards to win.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  onClick={() => createAndJoinRoom()}
                  className="inline-flex items-center justify-center gap-2.5 px-7 py-4 rounded-xl bg-[#E3350D] hover:bg-[#F0441C] text-white font-black uppercase tracking-wider text-sm border-b-4 border-[#991B1B] active:border-b-0 active:translate-y-1 transition-all shadow-[0_12px_32px_rgba(227,53,13,0.35)] cursor-pointer"
                >
                  <PokeballMark className="w-5 h-5 text-[#991B1B]" />
                  New Battle Room
                </button>

                <form onSubmit={joinRoom} className="flex flex-1 gap-2 max-w-md">
                  <input
                    type="text"
                    value={roomId}
                    onChange={(e) => setRoomId(e.target.value)}
                    placeholder="ROOM CODE"
                    maxLength={10}
                    className="flex-1 px-4 py-3.5 rounded-xl bg-[#070B14] border border-white/15 text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FFCB05] font-mono font-bold tracking-[0.2em] uppercase text-sm"
                  />
                  <button
                    type="submit"
                    className="px-5 py-3.5 rounded-xl bg-[#2A75BB] hover:bg-[#3585D1] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#1B4D7E] active:border-b-0 active:translate-y-1 transition-all cursor-pointer shrink-0"
                  >
                    Join
                  </button>
                </form>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#070B14]/85 border border-white/10 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-[#FFCB05]">
                    Tactical Type Chart
                  </span>
                  <h2 className="text-sm font-black text-white mt-0.5">
                    Elemental Matchup Checker
                  </h2>
                </div>
                <span className="text-[10px] font-bold px-2 py-1 rounded bg-white/5 border border-white/10 text-slate-300">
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
            {hasCustomDeck && (
              <button
                onClick={() => createAndJoinRoom('custom')}
                className="relative overflow-hidden text-left group rounded-2xl bg-gradient-to-br from-[#1A1A0B] via-[#11182B] to-[#0B1120] border-2 border-[#FFCB05]/75 hover:border-[#FFCB05] p-5 transition-all duration-300 hover:-translate-y-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.5)] cursor-pointer flex flex-col justify-between"
              >
                <PokeballWatermark className="pointer-events-none absolute -right-8 -bottom-8 w-36 h-36 text-[#FFCB05]/[0.08] transition-transform duration-500 group-hover:rotate-45" />
                <div>
                  <span className="inline-block px-2 py-0.5 rounded bg-[#FFCB05] text-[#070B14] text-[10px] font-black uppercase tracking-wider mb-3">
                    Saved Forge Build
                  </span>
                  <h3 className="text-lg font-black uppercase tracking-tight text-white">
                    Custom League Deck
                  </h3>
                  <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                    Launch directly into a stadium room with your custom Pokémon roster and Trainer support cards.
                  </p>
                </div>
                <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs font-black uppercase tracking-wider text-[#FFCB05]">
                  <span>Deploy Custom Deck</span>
                  <span className="transition-transform group-hover:translate-x-1">→</span>
                </div>
              </button>
            )}

            {topDecks.map((deck, idx) => (
              <button
                key={deck.id}
                onClick={() => createAndJoinRoom(deck.id)}
                className="relative overflow-hidden text-left group rounded-2xl bg-[#0D1426] hover:bg-[#111B33] border border-white/10 hover:border-white/25 transition-all duration-300 hover:-translate-y-1.5 shadow-[0_14px_36px_rgba(0,0,0,0.45)] cursor-pointer flex flex-col justify-between"
              >
                <div className={`h-2 w-full bg-gradient-to-r ${deck.themeColor}`} />
                <PokeballWatermark className="pointer-events-none absolute -right-8 -bottom-8 w-36 h-36 text-white/[0.04] transition-transform duration-500 group-hover:rotate-45" />

                <div className="p-5 flex-1 flex flex-col justify-between relative z-10">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                        DECK #{String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">
                        30 Cards
                      </span>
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