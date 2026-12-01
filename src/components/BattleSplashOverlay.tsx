'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { BattleEvent } from '@/types/tcg';

interface BattleSplashOverlayProps {
  event: BattleEvent | null;
}

const ELEMENT_GRADIENTS: Record<string, string> = {
  Fire: 'from-orange-600 via-red-600 to-amber-500',
  Water: 'from-sky-500 via-blue-600 to-cyan-400',
  Grass: 'from-emerald-500 via-green-600 to-lime-400',
  Lightning: 'from-amber-400 via-yellow-500 to-orange-400',
  Wind: 'from-cyan-400 via-teal-500 to-sky-300',
  Psychic: 'from-fuchsia-600 via-purple-600 to-pink-500',
  Fighting: 'from-amber-700 via-orange-700 to-red-600',
  Darkness: 'from-purple-900 via-violet-800 to-fuchsia-700',
  Metal: 'from-slate-400 via-zinc-500 to-sky-300',
  Dragon: 'from-amber-500 via-indigo-600 to-rose-500',
  Colorless: 'from-sky-400 via-indigo-500 to-amber-400',
};

const EVENT_HEADERS: Record<BattleEvent['type'], string> = {
  ATTACK: 'ELEMENTAL STRIKE',
  KO: 'CRITICAL KNOCKOUT',
  DEFEND: 'AEGIS GUARD ACTIVATED',
  SUMMON: 'POKÉMON SUMMONED',
  TRAINER: 'TRAINER CARD ACTIVATED',
  HEAL: 'RECOVERY SURGE',
  ENERGY: 'ENERGY OVERCHARGE',
  STATUS: 'STATUS AFFLICTION',
};

export const BattleSplashOverlay = ({ event }: BattleSplashOverlayProps) => {
  const [visibleEvent, setVisibleEvent] = useState<BattleEvent | null>(null);

  useEffect(() => {
    if (!event) return;
    setVisibleEvent(event);
    const ms = event.type === 'KO' ? 1450 : event.type === 'ATTACK' ? 1250 : 1050;
    const timer = setTimeout(() => setVisibleEvent(null), ms);
    return () => clearTimeout(timer);
  }, [event?.id]);

  if (!visibleEvent) return null;

  const gradient =
    visibleEvent.type === 'DEFEND'
      ? 'from-sky-500 via-cyan-400 to-blue-600'
      : visibleEvent.type === 'KO'
      ? 'from-rose-600 via-amber-500 to-red-700'
      : ELEMENT_GRADIENTS[visibleEvent.element] || ELEMENT_GRADIENTS.Colorless;

  return (
    <div
      key={visibleEvent.id}
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-2xl"
    >
      <div className="animate-splash-flash absolute inset-0 bg-white/30" />

      <div className="animate-splash-band relative w-full py-4 md:py-5 flex items-center justify-center">
        <div
          className={`absolute inset-0 bg-gradient-to-r ${gradient} opacity-90 -skew-y-2 border-y-2 border-white/60 shadow-[0_0_50px_rgba(0,0,0,0.9)]`}
        />
        <div className="absolute inset-0 bg-[repeating-linear-gradient(115deg,rgba(255,255,255,0.16)_0px,rgba(255,255,255,0.16)_2px,transparent_2px,transparent_18px)] -skew-y-2" />

        <div className="relative z-10 flex items-center gap-4 md:gap-6 px-6 max-w-2xl">
          {visibleEvent.cardImage && (
            <div className="animate-splash-card relative w-20 h-28 md:w-24 md:h-32 rounded-xl overflow-hidden border-2 border-white shadow-[0_0_30px_rgba(255,255,255,0.6)] shrink-0 -rotate-3">
              <Image
                src={visibleEvent.cardImage}
                alt={visibleEvent.cardName || 'Card'}
                fill
                sizes="120px"
                className="object-cover"
              />
            </div>
          )}

          <div className="text-left drop-shadow-[0_4px_14px_rgba(0,0,0,0.85)]">
            <p className="text-[10px] md:text-xs font-black uppercase tracking-[0.25em] text-white/90">
              {EVENT_HEADERS[visibleEvent.type]}
            </p>
            <h3 className="text-2xl md:text-4xl font-black italic uppercase tracking-tight text-white leading-none mt-1">
              {visibleEvent.label || visibleEvent.cardName}
            </h3>
            <div className="flex flex-wrap items-center gap-2 mt-2">
              {visibleEvent.subtitle && (
                <span className="text-xs font-bold text-white/95 bg-black/45 px-2.5 py-0.5 rounded-full border border-white/25">
                  {visibleEvent.subtitle}
                </span>
              )}
              {visibleEvent.damage !== undefined && (
                <span className="text-xs font-black text-amber-200 bg-black/60 px-2.5 py-0.5 rounded-full border border-amber-300/60">
                  {visibleEvent.damage} DMG
                </span>
              )}
              {visibleEvent.isSuperEffective && (
                <span className="text-xs font-black text-slate-950 bg-amber-300 px-2.5 py-0.5 rounded-full">
                  COUNTER ×1.5!
                </span>
              )}
              {visibleEvent.wasBlocked && (
                <span className="text-xs font-black text-slate-950 bg-sky-300 px-2.5 py-0.5 rounded-full">
                  SHIELD BLOCKED -50%
                </span>
              )}
              {visibleEvent.statusApplied && (
                <span className="text-xs font-black text-white bg-purple-700 px-2.5 py-0.5 rounded-full border border-purple-300/60">
                  {visibleEvent.statusApplied}!
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};