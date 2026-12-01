'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { BotDifficulty, RoomVisibility, SavedDeckSlot, TcgCard } from '@/types/tcg';
import { BattleElement, ELEMENT_MATRIX, resolveCardElement } from '@/lib/elements';
import { TcgCardDetailModal } from '@/components/TcgCardDetailModal';

const QUICK_SEARCHES = [
  'Charizard',
  'Mewtwo',
  'Rayquaza',
  'Lugia',
  'Gengar',
  'Greninja',
  'Lucario',
  'Umbreon',
  'Garchomp',
  'Dragonite',
];

const ALL_ELEMENTS = Object.keys(ELEMENT_MATRIX) as BattleElement[];

function getMaxDamage(card: TcgCard): number {
  return Math.max(
    0,
    ...(card.attacks || []).map((a) => {
      const parsed = parseInt(a.damage?.replace(/\D/g, '') || '0', 10);
      return Number.isNaN(parsed) ? 0 : parsed;
    })
  );
}

function readLocalSlots(): SavedDeckSlot[] {
  try {
    const raw = JSON.parse(localStorage.getItem('atelier_saved_decks') || '[]');
    if (Array.isArray(raw) && raw.length > 0) return raw;
    const legacy = JSON.parse(localStorage.getItem('atelier_custom_deck') || '[]');
    if (Array.isArray(legacy) && legacy.length >= 4) {
      return [{ id: 'local-1', name: 'Custom Deck 1', pokemon: legacy, updatedAt: Date.now() }];
    }
  } catch {}
  return [];
}

export default function DeckBuilderPage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TcgCard[]>([]);
  const [deck, setDeck] = useState<TcgCard[]>([]);
  const [savedSlots, setSavedSlots] = useState<SavedDeckSlot[]>([]);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const [deckName, setDeckName] = useState('My League Deck');
  const [inspectCard, setInspectCard] = useState<TcgCard | null>(null);
  const [elementFilter, setElementFilter] = useState<BattleElement | 'ALL'>('ALL');
  const [visibility, setVisibility] = useState<RoomVisibility>('PUBLIC');
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setSavedSlots(readLocalSlots());

    fetch('/api/deck')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.savedDecks) && d.savedDecks.length > 0) {
          setSavedSlots(d.savedDecks);
          localStorage.setItem('atelier_saved_decks', JSON.stringify(d.savedDecks));
        }
      })
      .catch(() => {});

    setSearching(true);
    fetch(
      '/api/cards?names=charizard,rayquaza,pikachu,lugia,greninja,gengar,lucario,mewtwo,garchomp,umbreon,dragonite,volcarona'
    )
      .then((r) => r.json())
      .then((d) => setResults(d.cards || []))
      .catch(() => {})
      .finally(() => setSearching(false));
  }, []);

  const loadSlotIntoForge = async (slot: SavedDeckSlot) => {
    setActiveSlotId(slot.id);
    setDeckName(slot.name);
    setStatusMsg(`Loading "${slot.name}"...`);
    try {
      const res = await fetch(`/api/cards?names=${encodeURIComponent(slot.pokemon.join(','))}`);
      if (res.ok) {
        const data = await res.json();
        setDeck((data.cards || []).slice(0, 8));
        setStatusMsg(`Loaded "${slot.name}" (${slot.pokemon.length} Pokémon).`);
      }
    } catch {
      setStatusMsg('Failed to load slot cards.');
    }
  };

  const startNewSlot = () => {
    setActiveSlotId(null);
    setDeckName(`League Deck ${savedSlots.length + 1}`);
    setDeck([]);
    setStatusMsg(null);
  };

  const runSearch = async (term: string) => {
    const clean = term.trim();
    if (clean.length < 2) return;
    setQuery(clean);
    setElementFilter('ALL');
    setSearching(true);
    try {
      const res = await fetch(`/api/cards?search=${encodeURIComponent(clean)}`);
      const data = await res.json();
      setResults(data.cards || []);
    } finally {
      setSearching(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const toggleCard = (card: TcgCard) => {
    setStatusMsg(null);
    setDeck((prev) => {
      if (prev.some((c) => c.id === card.id)) {
        return prev.filter((c) => c.id !== card.id);
      }
      if (prev.length >= 8) {
        setStatusMsg('Deck core is full (8/8). Remove a card first to swap.');
        return prev;
      }
      return [...prev, card];
    });
  };

  const persistCurrentSlot = async (): Promise<string[] | null> => {
    if (deck.length < 4) {
      setStatusMsg('Pick at least 4 Pokémon to save your deck.');
      return null;
    }

    setSaving(true);
    const names = deck.map((c) => c.name);
    const cleanTitle = deckName.trim().slice(0, 24) || 'Custom League Deck';
    const nextId = activeSlotId || `slot-${Date.now().toString(36)}`;

    const nextSlot: SavedDeckSlot = {
      id: nextId,
      name: cleanTitle,
      pokemon: names,
      updatedAt: Date.now(),
    };

    const updatedLocal = [nextSlot, ...savedSlots.filter((s) => s.id !== nextId)].slice(0, 5);
    setSavedSlots(updatedLocal);
    setActiveSlotId(nextId);
    localStorage.setItem('atelier_saved_decks', JSON.stringify(updatedLocal));
    localStorage.setItem('atelier_custom_deck', JSON.stringify(names));

    try {
      const res = await fetch('/api/deck', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'save', slotId: nextId, name: cleanTitle, pokemon: names }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.user?.savedDecks) {
          setSavedSlots(data.user.savedDecks);
          localStorage.setItem('atelier_saved_decks', JSON.stringify(data.user.savedDecks));
        }
        setStatusMsg(`Saved "${cleanTitle}" to your Trainer account!`);
      } else {
        setStatusMsg(`Saved "${cleanTitle}" locally in this browser.`);
      }
    } catch {
      setStatusMsg(`Saved "${cleanTitle}" locally in this browser.`);
    } finally {
      setSaving(false);
    }

    return names;
  };

  const deleteSlot = async (slotId: string) => {
    const filtered = savedSlots.filter((s) => s.id !== slotId);
    setSavedSlots(filtered);
    localStorage.setItem('atelier_saved_decks', JSON.stringify(filtered));
    if (activeSlotId === slotId) setActiveSlotId(null);

    await fetch('/api/deck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete', slotId }),
    }).catch(() => {});
  };

  const launchRoom = async (botDifficulty?: BotDifficulty) => {
    const names = await persistCurrentSlot();
    if (!names) return;

    setLaunching(true);
    try {
      const guestName = localStorage.getItem('atelier_guest_name') || 'Trainer';
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visibility,
          deckId: 'custom',
          customPokemon: names,
          botDifficulty,
          hostName: guestName,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.message || 'Could not create battle room.');
        setLaunching(false);
        return;
      }
      router.push(`/room/${data.roomId}`);
    } catch {
      setStatusMsg('Network error launching room.');
      setLaunching(false);
    }
  };

  const filteredResults = useMemo(() => {
    if (elementFilter === 'ALL') return results;
    return results.filter((c) => resolveCardElement(c) === elementFilter);
  }, [results, elementFilter]);

  const deckCoverage = useMemo(() => {
    const counters = new Set<BattleElement>();
    deck.forEach((c) => {
      const el = resolveCardElement(c);
      ELEMENT_MATRIX[el].counters.forEach((t) => counters.add(t));
    });
    return Array.from(counters);
  }, [deck]);

  return (
    <main className="relative min-h-screen bg-[#070B14] text-white overflow-x-hidden pb-16">
      <div
        className="pointer-events-none fixed inset-0 opacity-[0.14]"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      <TcgCardDetailModal
        card={inspectCard}
        onClose={() => setInspectCard(null)}
        isInDeck={Boolean(inspectCard && deck.some((c) => c.id === inspectCard.id))}
        deckFull={deck.length >= 8}
        onToggleDeck={toggleCard}
      />

      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070B14]/88 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 md:px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="text-xs font-black uppercase tracking-wider px-3 py-2 rounded-lg bg-[#11182B] hover:bg-[#19233D] border border-white/10 text-slate-200 hover:text-[#FFCB05] transition-colors"
            >
              ← Stadium Lobby
            </Link>
            <div className="leading-tight">
              <h1 className="text-lg md:text-xl font-black uppercase tracking-tight text-white">
                Atelier <span className="text-[#FFCB05]">Deck Forge</span>
              </h1>
              <p className="text-[11px] text-slate-400">
                Save up to 5 named deck slots · Hover any card to Inspect stats & evolution
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-[#0B1222] p-1 rounded-xl border border-white/10">
              {(['PUBLIC', 'FRIENDS_ONLY', 'PRIVATE'] as RoomVisibility[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setVisibility(v)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                    visibility === v
                      ? v === 'PUBLIC'
                        ? 'bg-emerald-500 text-slate-950'
                        : v === 'FRIENDS_ONLY'
                        ? 'bg-[#FFCB05] text-[#070B14]'
                        : 'bg-slate-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {v === 'PUBLIC' ? 'Public' : v === 'FRIENDS_ONLY' ? 'Friends' : 'Private'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => launchRoom('GYM_LEADER')}
              disabled={deck.length < 4 || launching}
              className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black uppercase tracking-wider text-xs disabled:opacity-40 cursor-pointer"
            >
              Test vs AI
            </button>

            <button
              type="button"
              onClick={() => launchRoom()}
              disabled={deck.length < 4 || launching}
              className="px-5 py-2.5 rounded-xl bg-[#E3350D] hover:bg-[#F0441C] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#991B1B] active:border-b-0 active:translate-y-0.5 transition-all shadow-[0_8px_24px_rgba(227,53,13,0.35)] disabled:opacity-40 cursor-pointer"
            >
              {launching ? 'Launching...' : `Launch 1v1 (${deck.length}/8)`}
            </button>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-7xl mx-auto px-4 md:px-6 pt-6 space-y-6">
        {statusMsg && (
          <div className="bg-amber-500/15 border border-[#FFCB05]/60 text-[#FFCB05] px-4 py-3 rounded-xl text-xs font-bold flex items-center justify-between">
            <span>{statusMsg}</span>
            <button onClick={() => setStatusMsg(null)} className="underline cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        <section className="rounded-2xl bg-[#0B1222] border border-white/10 p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                Saved Deck Slots ({savedSlots.length}/5):
              </span>
              {savedSlots.map((slot) => (
                <div
                  key={slot.id}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${
                    activeSlotId === slot.id
                      ? 'bg-[#FFCB05]/20 border-[#FFCB05] text-[#FFCB05]'
                      : 'bg-[#070B14] border-white/15 text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadSlotIntoForge(slot)}
                    className="cursor-pointer hover:text-white"
                  >
                    {slot.name} ({slot.pokemon.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSlot(slot.id)}
                    className="text-slate-500 hover:text-rose-400 ml-1 cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              ))}
              {savedSlots.length < 5 && (
                <button
                  type="button"
                  onClick={startNewSlot}
                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-dashed border-white/25 text-xs font-bold text-slate-300 cursor-pointer"
                >
                  + New Slot
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={24}
                value={deckName}
                onChange={(e) => setDeckName(e.target.value)}
                placeholder="Deck Slot Name"
                className="px-3 py-1.5 rounded-lg bg-[#070B14] border border-white/15 text-xs font-bold text-white focus:outline-none focus:border-[#FFCB05] w-44"
              />
              <button
                type="button"
                disabled={deck.length < 4 || saving}
                onClick={persistCurrentSlot}
                className="px-3.5 py-1.5 rounded-lg bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] text-xs font-black uppercase cursor-pointer disabled:opacity-40"
              >
                {saving ? 'Saving...' : 'Save Slot'}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-xs font-black uppercase tracking-[0.2em] text-[#FFCB05]">
                Active Forge Core ({deck.length}/8)
              </span>
              <div className="w-28 h-2 rounded-full bg-[#070B14] border border-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-emerald-400 transition-all duration-300"
                  style={{ width: `${(deck.length / 8) * 100}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {deckCoverage.length > 0 && (
                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400">
                  <span className="uppercase">Counters:</span>
                  {deckCoverage.slice(0, 6).map((c) => (
                    <span
                      key={c}
                      className={`px-1.5 py-0.5 rounded border ${ELEMENT_MATRIX[c].color}`}
                    >
                      {ELEMENT_MATRIX[c].icon} {c}
                    </span>
                  ))}
                </div>
              )}
              {deck.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDeck([])}
                  className="text-xs font-bold text-rose-400 hover:text-rose-300 ml-2 cursor-pointer"
                >
                  Clear Core
                </button>
              )}
            </div>
          </div>

          {deck.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#070B14]/60 py-6 text-center text-xs text-slate-400">
              Select 4 to 8 Pokémon below to forge your core. Trainer Item & Supporter cards are automatically shuffled in.
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {deck.map((card) => {
                const el = resolveCardElement(card);
                const meta = ELEMENT_MATRIX[el];
                return (
                  <div
                    key={card.id}
                    className="flex items-center gap-2 bg-[#070B14] border border-[#FFCB05]/50 rounded-xl pl-1.5 pr-2.5 py-1.5 shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => setInspectCard(card)}
                      className="flex items-center gap-2 cursor-pointer group"
                    >
                      <div className="relative w-7 h-10 rounded overflow-hidden border border-white/15 shrink-0">
                        <Image
                          src={card.images.small}
                          alt={card.name}
                          fill
                          sizes="36px"
                          className="object-cover"
                        />
                      </div>
                      <div className="text-left leading-tight">
                        <span className="block text-xs font-black text-white group-hover:text-[#FFCB05]">
                          {card.name}
                        </span>
                        <span className="block text-[10px] text-slate-400">
                          {meta.icon} {el} · {card.hp} HP
                        </span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleCard(card)}
                      aria-label={`Remove ${card.name}`}
                      className="ml-1 text-slate-500 hover:text-rose-400 text-xs font-black cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="space-y-3">
          <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any Pokémon card (e.g. Charizard, Lugia, Rayquaza, Gardevoir)..."
              className="flex-1 px-4 py-3.5 rounded-xl bg-[#0B1222] border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FFCB05]"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-7 py-3.5 rounded-xl bg-[#2A75BB] hover:bg-[#3585D1] text-white font-black uppercase tracking-wider text-xs border-b-4 border-[#1B4D7E] active:border-b-0 active:translate-y-0.5 transition-all cursor-pointer shrink-0"
            >
              {searching ? 'Scanning TCGdex...' : 'Search Cards'}
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 mr-1">
              Quick Find:
            </span>
            {QUICK_SEARCHES.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => runSearch(name)}
                className="px-2.5 py-1 rounded-lg bg-[#0D1426] hover:bg-[#162240] border border-white/10 hover:border-[#FFCB05]/50 text-[11px] font-bold text-slate-300 hover:text-[#FFCB05] transition-colors cursor-pointer"
              >
                {name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setElementFilter('ALL')}
              className={`px-3 py-1 rounded-lg text-[11px] font-black uppercase border cursor-pointer transition-all ${
                elementFilter === 'ALL'
                  ? 'bg-[#FFCB05] text-[#070B14] border-[#FFCB05]'
                  : 'bg-[#0B1222] text-slate-400 border-white/10 hover:text-white'
              }`}
            >
              All ({results.length})
            </button>
            {ALL_ELEMENTS.map((el) => {
              const count = results.filter((c) => resolveCardElement(c) === el).length;
              if (count === 0) return null;
              const meta = ELEMENT_MATRIX[el];
              const active = elementFilter === el;
              return (
                <button
                  key={el}
                  type="button"
                  onClick={() => setElementFilter(el)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition-all ${
                    meta.color
                  } ${active ? 'ring-2 ring-white scale-105' : 'opacity-75 hover:opacity-100'}`}
                >
                  {meta.icon} {el} ({count})
                </button>
              );
            })}
          </div>
        </section>

        {searching ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div
                key={i}
                className="aspect-[5/7] rounded-2xl bg-[#0D1426] border border-white/10 animate-pulse"
              />
            ))}
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="rounded-2xl bg-[#0B1222] border border-white/10 p-12 text-center text-sm text-slate-400">
            No matching playable cards found. Try another Pokémon name or clear the element filter.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
            {filteredResults.map((card) => {
              const picked = deck.some((c) => c.id === card.id);
              const el = resolveCardElement(card);
              const meta = ELEMENT_MATRIX[el];
              const maxDmg = getMaxDamage(card);

              return (
                <div
                  key={card.id}
                  onClick={() => toggleCard(card)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setInspectCard(card);
                  }}
                  className={`group relative rounded-2xl p-3 border transition-all duration-300 cursor-pointer flex flex-col justify-between hover:-translate-y-2 ${
                    picked
                      ? 'bg-gradient-to-b from-[#FFCB05]/15 via-[#0E172E] to-[#080E1E] border-[#FFCB05] shadow-[0_18px_40px_rgba(255,203,5,0.22)]'
                      : 'bg-[#0B1222] border-white/10 hover:border-[#FFCB05]/65 hover:shadow-[0_22px_48px_rgba(0,0,0,0.75)]'
                  }`}
                >
                  <div className="relative aspect-[5/7] w-full rounded-xl overflow-hidden bg-[#070B14] mb-3">
                    <Image
                      src={card.images.large || card.images.small}
                      alt={card.name}
                      fill
                      sizes="(max-width: 768px) 45vw, 240px"
                      className="object-cover transition-transform duration-500 group-hover:scale-105"
                    />

                    {picked && (
                      <div className="absolute top-2 right-2 z-10 px-2.5 py-1 rounded-lg bg-[#FFCB05] text-[#070B14] text-[10px] font-black uppercase tracking-wider shadow-lg">
                        ✓ In Deck
                      </div>
                    )}

                    {card.abilities && card.abilities.length > 0 && (
                      <div className="absolute top-2 left-2 z-10 px-2 py-0.5 rounded-md bg-[#E3350D]/90 text-white text-[9px] font-black uppercase tracking-wider shadow">
                        Ability
                      </div>
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-[#070B14] via-[#070B14]/45 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-200 flex flex-col justify-end p-2.5 gap-1.5 z-20">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setInspectCard(card);
                        }}
                        className="w-full py-2.5 rounded-xl bg-[#070B14]/92 hover:bg-[#FFCB05] text-white hover:text-[#070B14] border border-[#FFCB05]/70 font-black uppercase tracking-wider text-[11px] flex items-center justify-center gap-1.5 backdrop-blur-md transition-all shadow-xl cursor-pointer"
                      >
                        Inspect Card
                      </button>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCard(card);
                        }}
                        className={`w-full py-2 rounded-xl font-black uppercase tracking-wider text-[10px] transition-all cursor-pointer ${
                          picked
                            ? 'bg-rose-600/90 hover:bg-rose-500 text-white'
                            : 'bg-[#2A75BB] hover:bg-[#3585D1] text-white'
                        }`}
                      >
                        {picked ? 'Remove From Deck' : '+ Add to Deck'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <h3 className="text-sm font-black text-white truncate group-hover:text-[#FFCB05] transition-colors">
                        {card.name}
                      </h3>
                      <span className="text-xs font-black text-emerald-400 shrink-0">
                        {card.hp || '70'} HP
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1 text-[10px]">
                      <span className={`font-bold px-2 py-0.5 rounded border ${meta.color}`}>
                        {meta.icon} {el}
                      </span>
                      <span className="text-slate-400 font-bold truncate">
                        {card.evolvesFrom ? `From ${card.evolvesFrom}` : card.stage || 'Basic'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-white/10 text-[10px] text-slate-400 font-semibold">
                      <span>
                        Max ATK: <strong className="text-[#FF7A59]">{maxDmg || 20}</strong>
                      </span>
                      <span className="truncate max-w-[55%] text-right">
                        {card.rarity || 'Rare'}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}