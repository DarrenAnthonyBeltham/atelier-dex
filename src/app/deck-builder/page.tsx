'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { TcgCard } from '@/types/tcg';
import { ELEMENT_MATRIX, resolveCardElement } from '@/lib/elements';

export default function DeckBuilderPage() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TcgCard[]>([]);
  const [deck, setDeck] = useState<TcgCard[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Load popular starters on mount
  useEffect(() => {
    fetch('/api/cards?names=charizard,rayquaza,pikachu,lugia,greninja,gengar,lucario,mewtwo')
      .then((r) => r.json())
      .then((d) => setResults(d.cards || []))
      .catch(() => {});
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/cards?search=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      setResults(data.cards || []);
    } finally {
      setSearching(false);
    }
  };

  const toggleCard = (card: TcgCard) => {
    setDeck((prev) => {
      if (prev.some((c) => c.id === card.id)) {
        return prev.filter((c) => c.id !== card.id);
      }
      if (prev.length >= 8) return prev;
      return [...prev, card];
    });
  };

  const saveAndBattle = async () => {
    if (deck.length < 4) {
      setStatusMsg('Pick at least 4 Pokémon first.');
      return;
    }
    const names = deck.map((c) => c.name);
    localStorage.setItem('atelier_custom_deck', JSON.stringify(names));

    // Also persist to account if logged in
    await fetch('/api/deck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pokemon: names }),
    }).catch(() => {});

    const roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    router.push(`/room/${roomId}?deck=custom`);
  };

  return (
    <main className="min-h-screen bg-slate-950 text-white p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        <header className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <div>
            <Link href="/" className="text-sm font-bold text-amber-400 hover:text-amber-300">
              ← Back to Lobby
            </Link>
            <h1 className="text-3xl md:text-4xl font-black mt-1">Custom Deck Forge</h1>
            <p className="text-xs text-slate-400 mt-1">
              Build a 4–8 Pokémon core (Trainer cards are auto-added). Balance your elements to counter opponents!
            </p>
          </div>
          <button
            onClick={saveAndBattle}
            disabled={deck.length < 4}
            className="bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-black px-6 py-3 rounded-xl shadow-lg hover:brightness-110 disabled:opacity-40 cursor-pointer"
          >
            ⚔️ Save & Launch Room ({deck.length}/8)
          </button>
        </header>

        {statusMsg && (
          <div className="mb-4 bg-amber-500/20 border border-amber-400 text-amber-200 px-4 py-2 rounded-xl text-xs font-bold">
            {statusMsg}
          </div>
        )}

        {/* Current Deck Strip */}
        <section className="bg-slate-900 border border-slate-700 rounded-2xl p-4 mb-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-amber-400">
              Your Custom Core ({deck.length}/8)
            </h2>
            {deck.length > 0 && (
              <button
                onClick={() => setDeck([])}
                className="text-xs text-rose-400 hover:underline cursor-pointer"
              >
                Clear All
              </button>
            )}
          </div>
          {deck.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              Click cards below to add them to your custom deck.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {deck.map((card) => {
                const el = resolveCardElement(card);
                const meta = ELEMENT_MATRIX[el];
                return (
                  <button
                    key={card.id}
                    onClick={() => toggleCard(card)}
                    className="flex items-center gap-2 bg-slate-950 border border-amber-400/50 px-3 py-1.5 rounded-xl text-xs font-bold hover:border-rose-400 cursor-pointer"
                  >
                    <span>{meta.icon}</span>
                    <span>{card.name}</span>
                    <span className="text-slate-500">✕</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex gap-2 mb-6">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any Pokémon (e.g. Garchomp, Lugia, Rayquaza, Umbreon)..."
            className="flex-1 px-4 py-3 rounded-xl bg-slate-900 border border-slate-700 text-sm focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            disabled={searching}
            className="bg-sky-500 hover:bg-sky-400 text-slate-950 font-black px-6 py-3 rounded-xl cursor-pointer"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        {/* Results Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
          {results.map((card) => {
            const picked = deck.some((c) => c.id === card.id);
            const el = resolveCardElement(card);
            const meta = ELEMENT_MATRIX[el];
            return (
              <div
                key={card.id}
                onClick={() => toggleCard(card)}
                className={`p-3 rounded-2xl border transition-all cursor-pointer ${
                  picked
                    ? 'bg-amber-400/15 border-amber-400 ring-2 ring-amber-400/40'
                    : 'bg-slate-900 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="relative aspect-[5/7] w-full mb-2">
                  <Image
                    src={card.images.small}
                    alt={card.name}
                    fill
                    sizes="220px"
                    className="object-contain rounded-lg"
                  />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-black truncate">{card.name}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${meta.color}`}>
                    {meta.icon} {el}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}