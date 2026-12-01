'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { TcgCard } from '@/types/tcg';
import { BattleElement, ELEMENT_MATRIX, resolveCardElement } from '@/lib/elements';

interface TcgCardDetailModalProps {
  card: TcgCard | null;
  onClose: () => void;
  isInDeck?: boolean;
  deckFull?: boolean;
  onToggleDeck?: (card: TcgCard) => void;
}

interface PokeEnrichment {
  pokedexId: number;
  genus: string;
  lore: string;
  evolvesFromSpecies: string | null;
  heightM: string;
  weightKg: string;
  stats: {
    hp: number;
    attack: number;
    defense: number;
    spAtk: number;
    spDef: number;
    speed: number;
  };
}

const enrichmentCache = new Map<string, PokeEnrichment>();

const ELEMENT_AURA: Record<BattleElement, { glow: string; border: string; bar: string }> = {
  Fire: { glow: 'rgba(227, 53, 13, 0.34)', border: 'border-[#E3350D]/55', bar: 'from-[#E3350D] to-orange-400' },
  Water: { glow: 'rgba(42, 117, 187, 0.38)', border: 'border-[#38BDF8]/55', bar: 'from-[#2A75BB] to-cyan-400' },
  Grass: { glow: 'rgba(34, 197, 94, 0.32)', border: 'border-emerald-400/55', bar: 'from-emerald-500 to-lime-300' },
  Lightning: { glow: 'rgba(255, 203, 5, 0.36)', border: 'border-[#FFCB05]/60', bar: 'from-[#FFCB05] to-amber-300' },
  Wind: { glow: 'rgba(34, 211, 238, 0.34)', border: 'border-cyan-400/55', bar: 'from-cyan-500 to-sky-300' },
  Psychic: { glow: 'rgba(217, 70, 239, 0.36)', border: 'border-fuchsia-400/55', bar: 'from-fuchsia-600 to-pink-400' },
  Fighting: { glow: 'rgba(234, 88, 12, 0.36)', border: 'border-orange-500/55', bar: 'from-amber-700 to-orange-400' },
  Darkness: { glow: 'rgba(139, 92, 246, 0.38)', border: 'border-purple-400/55', bar: 'from-purple-700 to-violet-400' },
  Metal: { glow: 'rgba(148, 163, 184, 0.32)', border: 'border-slate-300/50', bar: 'from-slate-500 to-slate-200' },
  Dragon: { glow: 'rgba(245, 158, 11, 0.38)', border: 'border-amber-400/60', bar: 'from-amber-500 to-rose-400' },
};

const ENERGY_PILL: Record<string, { bg: string; icon: string }> = {
  Fire: { bg: 'bg-orange-500/25 border-orange-400 text-orange-200', icon: '🔥' },
  Water: { bg: 'bg-sky-500/25 border-sky-400 text-sky-200', icon: '💧' },
  Grass: { bg: 'bg-emerald-500/25 border-emerald-400 text-emerald-200', icon: '🌿' },
  Lightning: { bg: 'bg-amber-400/25 border-amber-300 text-amber-200', icon: '⚡' },
  Psychic: { bg: 'bg-fuchsia-500/25 border-fuchsia-400 text-fuchsia-200', icon: '🔮' },
  Fighting: { bg: 'bg-amber-700/35 border-amber-500 text-amber-200', icon: '🥊' },
  Darkness: { bg: 'bg-purple-600/30 border-purple-400 text-purple-200', icon: '🌑' },
  Metal: { bg: 'bg-slate-400/25 border-slate-300 text-slate-100', icon: '⚙️' },
  Dragon: { bg: 'bg-yellow-500/25 border-yellow-400 text-yellow-200', icon: '🐉' },
  Colorless: { bg: 'bg-cyan-400/20 border-cyan-300 text-cyan-100', icon: '✦' },
};

const TRAINER_BADGES: Record<string, { badge: string; accent: string; summary: string }> = {
  HEAL_40: {
    badge: 'ITEM · RECOVERY',
    accent: 'from-emerald-500/25 to-teal-950/60 border-emerald-400/60',
    summary: 'Instantly restores 40 HP to your Active Pokémon and triggers a healing aura.',
  },
  DRAW_2: {
    badge: 'SUPPORTER · CARD ADVANTAGE',
    accent: 'from-sky-500/25 to-indigo-950/60 border-sky-400/60',
    summary: 'Immediately draws 2 fresh cards from the top of your deck into your hand.',
  },
  ENERGY_TURBO: {
    badge: 'ITEM · ENERGY ACCELERATION',
    accent: 'from-amber-400/25 to-orange-950/60 border-amber-400/60',
    summary: 'Grants +1 bonus Energy directly to your Active Pokémon without using your 1/turn attachment.',
  },
  BOSS_ORDERS: {
    badge: 'SUPPORTER · TACTICAL DISRUPTION',
    accent: 'from-purple-500/25 to-rose-950/60 border-purple-400/60',
    summary: "Breaks your opponent's Guard and forces their Active Pokémon to swap with a Benched Pokémon.",
  },
  CRUSHING_HAMMER: {
    badge: 'ITEM · ENERGY DENIAL',
    accent: 'from-slate-400/25 to-zinc-950/60 border-slate-300/60',
    summary: "Strips 1 attached Energy off your opponent's Active Pokémon to stall heavy attacks.",
  },
  FREE_SWITCH: {
    badge: 'ITEM · MOBILITY',
    accent: 'from-cyan-400/25 to-sky-950/60 border-cyan-300/60',
    summary: 'Instantly pivots your Active Pokémon with your Bench while keeping all attached Energy.',
  },
  PIERCE_30: {
    badge: 'TOOL · DIRECT DAMAGE',
    accent: 'from-orange-500/25 to-red-950/60 border-orange-400/60',
    summary: "Deals 30 unblockable piercing damage directly to your opponent's Active Pokémon as a free action.",
  },
  AEGIS_CHARM: {
    badge: 'TOOL · FREE GUARD',
    accent: 'from-blue-500/25 to-indigo-950/60 border-sky-400/60',
    summary: 'Projects a 50% damage-reduction shield onto your Active Pokémon without ending your turn.',
  },
};

function derivePokeLookup(card: TcgCard): string {
  if (card.dexId && card.dexId.length > 0) return String(card.dexId[0]);
  return card.name
    .replace(/\b(ex|gx|v|vmax|vstar|mega|radiant|shining|alolan|galarian|hisuian|paldean|shadow rider|ice rider)\b/gi, '')
    .trim()
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
}

export const TcgCardDetailModal = ({
  card,
  onClose,
  isInDeck = false,
  deckFull = false,
  onToggleDeck,
}: TcgCardDetailModalProps) => {
  const modalRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, angle: 125 });
  const [enrichment, setEnrichment] = useState<PokeEnrichment | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  useEffect(() => {
    if (!card) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [card, onClose]);

  useEffect(() => {
    if (!card || !modalRef.current) return;
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, angle: 125 });

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.vault-shell',
        { opacity: 0, scale: 0.92, y: 24 },
        { opacity: 1, scale: 1, y: 0, duration: 0.42, ease: 'power3.out' }
      );
      gsap.fromTo(
        '.vault-card-stage',
        { rotateY: -22, scale: 0.88, opacity: 0 },
        { rotateY: 0, scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(1.4)' }
      );
      gsap.fromTo(
        '.vault-stagger',
        { opacity: 0, y: 12 },
        { opacity: 1, y: 0, duration: 0.4, stagger: 0.05, delay: 0.1, ease: 'power2.out' }
      );
    }, modalRef);

    return () => ctx.revert();
  }, [card?.id]);

  useEffect(() => {
    if (!card || card.cardKind === 'TRAINER') {
      setEnrichment(null);
      return;
    }

    const lookup = derivePokeLookup(card);
    if (!lookup) {
      setEnrichment(null);
      return;
    }

    const cached = enrichmentCache.get(lookup);
    if (cached) {
      setEnrichment(cached);
      return;
    }

    let cancelled = false;
    setLoadingStats(true);
    setEnrichment(null);

    (async () => {
      try {
        const pokeRes = await fetch(`https://pokeapi.co/api/v2/pokemon/${encodeURIComponent(lookup)}`);
        if (!pokeRes.ok || cancelled) return;
        const poke = await pokeRes.json();

        let genus = 'League Pokémon';
        let lore = '';
        let evolvesFromSpecies: string | null = null;

        try {
          const speciesRes = await fetch(`https://pokeapi.co/api/v2/pokemon-species/${poke.id}`);
          if (speciesRes.ok) {
            const sp = await speciesRes.json();
            const enGenus = sp.genera?.find(
              (g: { language?: { name?: string } }) => g.language?.name === 'en'
            );
            const enLore = sp.flavor_text_entries?.find(
              (e: { language?: { name?: string } }) => e.language?.name === 'en'
            );
            if (enGenus?.genus) genus = enGenus.genus;
            if (enLore?.flavor_text) {
              lore = String(enLore.flavor_text).replace(/[\n\f\r]+/g, ' ');
            }
            if (sp.evolves_from_species?.name) {
              evolvesFromSpecies = sp.evolves_from_species.name;
            }
          }
        } catch {}

        const statMap: Record<string, number> = {};
        for (const s of poke.stats || []) {
          statMap[s.stat.name] = s.base_stat;
        }

        const result: PokeEnrichment = {
          pokedexId: poke.id,
          genus,
          lore,
          evolvesFromSpecies,
          heightM: (poke.height / 10).toFixed(1),
          weightKg: (poke.weight / 10).toFixed(1),
          stats: {
            hp: statMap.hp || 75,
            attack: statMap.attack || 80,
            defense: statMap.defense || 75,
            spAtk: statMap['special-attack'] || 80,
            spDef: statMap['special-defense'] || 75,
            speed: statMap.speed || 75,
          },
        };

        enrichmentCache.set(lookup, result);
        if (!cancelled) setEnrichment(result);
      } catch {
      } finally {
        if (!cancelled) setLoadingStats(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [card?.id]);

  if (!card) return null;

  const isTrainer = card.cardKind === 'TRAINER';
  const element = resolveCardElement(card);
  const elMeta = ELEMENT_MATRIX[element];
  const aura = ELEMENT_AURA[element];
  const trainerInfo = TRAINER_BADGES[card.trainerEffect || ''];

  const evolutionOrigin = card.evolvesFrom || enrichment?.evolvesFromSpecies || null;
  const descriptionText =
    card.flavorText ||
    enrichment?.lore ||
    card.description ||
    'An elite League card crafted for competitive Stadium play.';

  const collectorNumber = card.localId
    ? card.setTotal
      ? `#${card.localId}/${card.setTotal}`
      : `#${card.localId}`
    : card.id.toUpperCase();

  const combatRating = enrichment
    ? Math.round(
        (enrichment.stats.hp +
          enrichment.stats.attack +
          enrichment.stats.defense +
          enrichment.stats.spAtk +
          enrichment.stats.spDef +
          enrichment.stats.speed) /
          6
      )
    : Number(card.hp || 70);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const angle = Math.round(Math.atan2(y - 0.5, x - 0.5) * (180 / Math.PI) + 180);
    setTilt({
      rx: (0.5 - y) * 24,
      ry: (x - 0.5) * 24,
      gx: x * 100,
      gy: y * 100,
      angle,
    });
  };

  return (
    <div
      ref={modalRef}
      className="fixed inset-0 bg-[#03060D]/88 backdrop-blur-lg flex items-center justify-center z-50 p-3 md:p-6"
      onClick={onClose}
    >
      <div
        className={`vault-shell w-full max-w-4xl bg-[#090F1D] border ${aura.border} rounded-3xl shadow-[0_32px_90px_rgba(0,0,0,0.92)] overflow-hidden relative flex flex-col max-h-[90dvh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-1.5 w-full shrink-0 bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB] z-30" />

        <button
          type="button"
          onClick={onClose}
          aria-label="Close inspector"
          className="absolute top-3.5 right-3.5 z-40 w-9 h-9 rounded-xl bg-[#070B14]/95 hover:bg-[#FFCB05] text-slate-200 hover:text-[#070B14] border border-white/20 font-black text-xl flex items-center justify-center transition-all cursor-pointer shadow-lg"
        >
          &times;
        </button>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden">
          <div
            className="lg:w-[42%] shrink-0 p-5 sm:p-6 md:p-8 flex flex-col items-center justify-between relative border-b lg:border-b-0 lg:border-r border-white/10"
            style={{
              background: `radial-gradient(circle at 50% 42%, ${aura.glow} 0%, #070B14 72%)`,
            }}
          >
            <div className="w-full flex items-center justify-between gap-2 pr-12 lg:pr-0 text-[10px] font-mono font-bold uppercase tracking-widest text-slate-300 z-10">
              <span className="px-2.5 py-1 rounded-md bg-[#070B14]/80 border border-white/10 truncate">
                {collectorNumber}
              </span>
              {card.rarity && (
                <span className="px-2.5 py-1 rounded-md bg-[#FFCB05]/15 border border-[#FFCB05]/45 text-[#FFCB05] truncate">
                  ★ {card.rarity}
                </span>
              )}
            </div>

            <div className="vault-card-stage my-5 sm:my-6 relative flex flex-col items-center">
              <div
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, angle: 125 })}
                style={{
                  transform: `perspective(1000px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
                }}
                className="relative w-52 sm:w-64 aspect-[5/7] rounded-2xl transition-transform duration-150 ease-out shadow-[0_28px_65px_rgba(0,0,0,0.92)] overflow-hidden ring-2 ring-white/25"
              >
                {card.images?.large || card.images?.small ? (
                  <Image
                    src={card.images.large || card.images.small}
                    alt={card.name}
                    fill
                    sizes="270px"
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#FFCB05]/25 via-[#0B1222] to-[#070B14] p-5 flex flex-col justify-between">
                    <span className="text-[10px] font-black tracking-widest text-[#FFCB05] uppercase">
                      {trainerInfo?.badge || 'TRAINER CARD'}
                    </span>
                    <h3 className="text-xl font-black text-white text-center">{card.name}</h3>
                    <p className="text-xs text-slate-300 text-center">{card.description}</p>
                  </div>
                )}

                <div
                  className="pointer-events-none absolute inset-0 opacity-30 mix-blend-color-dodge"
                  style={{
                    background: `linear-gradient(${tilt.angle}deg, rgba(255,0,128,0.45), rgba(255,203,5,0.45), rgba(56,189,248,0.5), rgba(168,85,247,0.45))`,
                  }}
                />
                <div
                  className="pointer-events-none absolute inset-0 opacity-45 mix-blend-overlay"
                  style={{
                    background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.95) 0%, rgba(255,255,255,0.18) 32%, transparent 65%)`,
                  }}
                />
              </div>

              <div
                className="mt-4 w-44 sm:w-48 h-3 rounded-full blur-md opacity-70"
                style={{ background: aura.glow }}
              />
            </div>

            <div className="w-full space-y-3 z-10">
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="bg-[#070B14]/85 border border-white/10 rounded-xl px-3 py-2">
                  <span className="block uppercase text-slate-500 font-bold">Illustrator</span>
                  <strong className="text-white truncate block">{card.illustrator || 'Official TCG'}</strong>
                </div>
                <div className="bg-[#070B14]/85 border border-white/10 rounded-xl px-3 py-2">
                  <span className="block uppercase text-slate-500 font-bold">Series / Set</span>
                  <strong className="text-[#FFCB05] truncate block">{card.setName || 'Atelier Series'}</strong>
                </div>
              </div>

              {onToggleDeck && !isTrainer && (
                <button
                  type="button"
                  disabled={!isInDeck && deckFull}
                  onClick={() => onToggleDeck(card)}
                  className={`w-full py-3 rounded-xl font-black uppercase tracking-wider text-xs transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isInDeck
                      ? 'bg-rose-600/20 hover:bg-rose-600/35 border border-rose-400/60 text-rose-200'
                      : 'bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] border-b-4 border-[#B48A00]'
                  }`}
                >
                  {isInDeck
                    ? '✓ In Your Deck — Remove'
                    : deckFull
                    ? 'Deck Full (8/8)'
                    : '+ Add Card to Deck Forge'}
                </button>
              )}
            </div>
          </div>

          <div className="lg:w-[58%] p-5 sm:p-6 md:p-7 lg:overflow-y-auto text-white space-y-5">
            <div className="vault-stagger border-b border-white/10 pb-4 lg:pr-10">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                {enrichment?.pokedexId && (
                  <span className="font-mono text-[11px] font-black px-2 py-0.5 rounded bg-[#070B14] border border-white/10 text-slate-300">
                    DEX #{String(enrichment.pokedexId).padStart(3, '0')}
                  </span>
                )}
                <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded bg-[#FFCB05]/15 border border-[#FFCB05]/45 text-[#FFCB05]">
                  {isTrainer ? trainerInfo?.badge || 'TRAINER' : card.stage || 'Basic'}
                </span>
                {!isTrainer && (
                  <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded border ${elMeta.color}`}>
                    {elMeta.icon} {element}
                  </span>
                )}
                {card.regulationMark && (
                  <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded bg-white/5 border border-white/15 text-slate-300">
                    REG {card.regulationMark}
                  </span>
                )}
              </div>

              <div className="flex items-end justify-between gap-3">
                <div>
                  <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight leading-none">
                    {card.name}
                  </h2>
                  {enrichment?.genus && (
                    <p className="text-xs font-bold text-slate-400 mt-1">
                      {enrichment.genus} · {enrichment.heightM}m · {enrichment.weightKg}kg
                    </p>
                  )}
                </div>
                {!isTrainer && (
                  <div className="text-right shrink-0">
                    <span className="block text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      Card HP
                    </span>
                    <span className="text-3xl font-black text-emerald-400 leading-none">
                      {card.hp || '70'}
                    </span>
                  </div>
                )}
              </div>

              {!isTrainer && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs bg-[#070B14] border border-white/10 rounded-xl px-3 py-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Evolution Lineage:
                  </span>
                  {evolutionOrigin ? (
                    <span className="flex items-center gap-1.5 font-bold flex-wrap">
                      <span className="capitalize px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300">
                        {evolutionOrigin}
                      </span>
                      <span className="text-[#FFCB05] font-black">→</span>
                      <span className="px-2 py-0.5 rounded bg-[#FFCB05]/15 border border-[#FFCB05]/40 text-[#FFCB05]">
                        {card.name} ({card.stage || 'Evolved'})
                      </span>
                    </span>
                  ) : (
                    <span className="font-bold text-emerald-300">
                      {card.stage || 'Basic'} Form · Direct Field Deployment
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="vault-stagger bg-[#0D1426] border border-white/10 rounded-2xl p-4">
              <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-sky-400 mb-1.5">
                {isTrainer ? 'Tactical Card Effect' : 'Pokédex Lore & Profile'}
              </span>
              <p className="text-xs md:text-sm text-slate-200 leading-relaxed">{descriptionText}</p>
              {isTrainer && trainerInfo?.summary && (
                <p className="text-xs text-slate-400 mt-2 leading-relaxed">{trainerInfo.summary}</p>
              )}
            </div>

            {!isTrainer && (
              <>
                <div className="vault-stagger bg-[#0D1426] border border-white/10 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[#FFCB05]">
                      Combat Attributes (ATK / DEF / SPD)
                    </span>
                    <span className="text-[11px] font-black px-2.5 py-0.5 rounded-md bg-[#070B14] border border-[#FFCB05]/40 text-[#FFCB05] shrink-0">
                      Rating {combatRating}
                    </span>
                  </div>

                  {loadingStats && !enrichment ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div key={n} className="h-9 rounded-lg bg-slate-800/60 animate-pulse" />
                      ))}
                    </div>
                  ) : enrichment ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2.5">
                      {[
                        { label: 'HP', val: enrichment.stats.hp },
                        { label: 'ATK', val: enrichment.stats.attack },
                        { label: 'DEF', val: enrichment.stats.defense },
                        { label: 'SP.ATK', val: enrichment.stats.spAtk },
                        { label: 'SP.DEF', val: enrichment.stats.spDef },
                        { label: 'SPD', val: enrichment.stats.speed },
                      ].map((st) => (
                        <div key={st.label} className="space-y-1">
                          <div className="flex justify-between text-[11px] font-black">
                            <span className="text-slate-400">{st.label}</span>
                            <span className="text-white">{st.val}</span>
                          </div>
                          <div className="w-full h-1.5 bg-[#070B14] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full bg-gradient-to-r ${aura.bar}`}
                              style={{ width: `${Math.min(100, Math.round((st.val / 160) * 100))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      TCG Power Profile: {card.hp || 70} HP · {card.attacks?.length || 1} Move(s)
                    </p>
                  )}

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10">
                    <div>
                      <span className="block text-[10px] font-black uppercase text-emerald-400 mb-1.5">
                        Counters (×1.5 DMG)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {elMeta.counters.map((c) => (
                          <span
                            key={c}
                            className={`text-[10px] px-2 py-0.5 rounded border font-bold ${ELEMENT_MATRIX[c].color}`}
                          >
                            {ELEMENT_MATRIX[c].icon} {c}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div>
                      <span className="block text-[10px] font-black uppercase text-sky-400 mb-1.5">
                        Resists (×0.75 DMG)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {elMeta.resists.map((r) => (
                          <span
                            key={r}
                            className={`text-[10px] px-2 py-0.5 rounded border font-bold ${ELEMENT_MATRIX[r].color}`}
                          >
                            {ELEMENT_MATRIX[r].icon} {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {card.abilities && card.abilities.length > 0 && (
                  <div className="vault-stagger space-y-2">
                    <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-rose-400">
                      Unique Card Ability
                    </span>
                    {card.abilities.map((ab) => (
                      <div
                        key={ab.name}
                        className="bg-rose-950/35 border border-rose-500/45 rounded-2xl p-3.5"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#E3350D] text-white">
                            {ab.type || 'Ability'}
                          </span>
                          <strong className="text-sm font-black text-rose-100">{ab.name}</strong>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{ab.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="vault-stagger space-y-2.5">
                  <span className="block text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                    Signature Attacks
                  </span>
                  {(card.attacks || []).map((atk) => {
                    const costs = atk.cost && atk.cost.length > 0 ? atk.cost : ['Colorless'];
                    return (
                      <div
                        key={atk.name}
                        className="bg-[#070B14] border border-white/10 hover:border-[#FFCB05]/45 rounded-2xl p-3.5 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <div className="flex items-center gap-1">
                              {costs.map((c, idx) => {
                                const pill = ENERGY_PILL[c] || ENERGY_PILL.Colorless;
                                return (
                                  <span
                                    key={idx}
                                    title={c}
                                    className={`w-6 h-6 rounded-full border text-[11px] flex items-center justify-center ${pill.bg}`}
                                  >
                                    {pill.icon}
                                  </span>
                                );
                              })}
                            </div>
                            <strong className="text-sm md:text-base font-black text-white">
                              {atk.name}
                            </strong>
                          </div>
                          <span className="text-xl font-black text-[#FFCB05] shrink-0">
                            {atk.damage || '20'}
                          </span>
                        </div>
                        {atk.text && (
                          <p className="text-xs text-slate-400 mt-2 leading-relaxed">{atk.text}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="vault-stagger grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
                  <div className="bg-[#070B14] border border-white/10 rounded-xl p-2.5">
                    <span className="block text-[9px] uppercase text-slate-500 font-bold">
                      TCG Weakness
                    </span>
                    <strong className="text-rose-300">
                      {card.weaknesses?.length
                        ? card.weaknesses.map((w) => `${w.type} ${w.value}`).join(', ')
                        : 'None'}
                    </strong>
                  </div>
                  <div className="bg-[#070B14] border border-white/10 rounded-xl p-2.5">
                    <span className="block text-[9px] uppercase text-slate-500 font-bold">
                      TCG Resistance
                    </span>
                    <strong className="text-sky-300">
                      {card.resistances?.length
                        ? card.resistances.map((r) => `${r.type} ${r.value}`).join(', ')
                        : 'None'}
                    </strong>
                  </div>
                  <div className="bg-[#070B14] border border-white/10 rounded-xl p-2.5">
                    <span className="block text-[9px] uppercase text-slate-500 font-bold">
                      Retreat Cost
                    </span>
                    <strong className="text-[#FFCB05]">
                      {'⚡'.repeat(Math.max(1, card.retreat ?? 1))}
                    </strong>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};