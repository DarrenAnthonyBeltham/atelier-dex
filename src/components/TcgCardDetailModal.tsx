'use client';

import { useState } from 'react';
import Image from 'next/image';
import { TcgCard } from '@/types/tcg';
import { ELEMENT_MATRIX, resolveCardElement } from '@/lib/elements';

interface TcgCardDetailModalProps {
  card: TcgCard | null;
  onClose: () => void;
}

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
    badge: 'ITEM • RECOVERY',
    accent: 'from-emerald-500/30 to-teal-900/50 border-emerald-400/60',
    summary: 'Instantly restores 40 HP to your Active Pokémon and triggers a healing aura.',
  },
  DRAW_2: {
    badge: 'SUPPORTER • CARD ADVANTAGE',
    accent: 'from-sky-500/30 to-indigo-900/50 border-sky-400/60',
    summary: 'Immediately draws 2 fresh cards from the top of your deck into your hand.',
  },
  ENERGY_TURBO: {
    badge: 'ITEM • ENERGY ACCELERATION',
    accent: 'from-amber-400/30 to-orange-900/50 border-amber-400/60',
    summary: 'Grants +1 bonus Energy directly to your Active Pokémon without using your 1/turn attachment.',
  },
  BOSS_ORDERS: {
    badge: 'SUPPORTER • TACTICAL DISRUPTION',
    accent: 'from-purple-500/30 to-rose-950/50 border-purple-400/60',
    summary: "Breaks your opponent's Guard and forces their Active Pokémon to swap with a Benched Pokémon.",
  },
};

export const TcgCardDetailModal = ({ card, onClose }: TcgCardDetailModalProps) => {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  if (!card) return null;

  const isTrainer = card.cardKind === 'TRAINER';
  const element = resolveCardElement(card);
  const elMeta = ELEMENT_MATRIX[element];
  const trainerInfo = TRAINER_BADGES[card.trainerEffect || ''];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 20,
      ry: (x - 0.5) * 20,
      gx: x * 100,
      gy: y * 100,
    });
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border border-amber-400/40 rounded-3xl shadow-[0_0_60px_rgba(0,0,0,0.9)] overflow-hidden relative flex flex-col md:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-slate-800/90 hover:bg-amber-400 text-slate-300 hover:text-slate-950 font-black text-xl flex items-center justify-center transition-colors cursor-pointer"
        >
          &times;
        </button>

        <div className="md:w-[44%] p-6 flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(251,191,36,0.12)_0%,_transparent_70%)] border-b md:border-b-0 md:border-r border-slate-800">
          <div
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 })}
            style={{
              transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
            className="relative w-60 aspect-[5/7] rounded-2xl transition-transform duration-150 ease-out shadow-[0_25px_50px_rgba(0,0,0,0.85)] overflow-hidden border border-white/20"
          >
            {card.images?.large || card.images?.small ? (
              <Image
                src={card.images.large || card.images.small}
                alt={card.name}
                fill
                sizes="260px"
                className="object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-amber-500/30 via-slate-900 to-indigo-950 p-5 flex flex-col justify-between">
                <span className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                  {trainerInfo?.badge || 'TRAINER CARD'}
                </span>
                <div className="text-center">
                  <div className="w-20 h-20 mx-auto rounded-full border-2 border-amber-400/70 bg-amber-400/10 flex items-center justify-center text-3xl font-black text-amber-300 mb-3">
                    ★
                  </div>
                  <h3 className="text-xl font-black text-white">{card.name}</h3>
                </div>
                <p className="text-xs text-slate-300 text-center">{card.description}</p>
              </div>
            )}

            <div
              className="pointer-events-none absolute inset-0 opacity-35 mix-blend-color-dodge transition-opacity"
              style={{
                background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.8), rgba(251,191,36,0.25) 35%, transparent 70%)`,
              }}
            />
          </div>

          <div className="mt-4 flex flex-wrap justify-center gap-2 text-[10px] text-slate-400">
            {card.setName && (
              <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700">
                Set: <strong className="text-slate-200">{card.setName}</strong>
              </span>
            )}
            {card.rarity && (
              <span className="px-2.5 py-1 rounded-full bg-slate-800/80 border border-slate-700 text-amber-300 font-bold">
                ★ {card.rarity}
              </span>
            )}
          </div>
        </div>

        <div className="md:w-[56%] p-6 flex flex-col justify-between max-h-[82vh] overflow-y-auto text-white">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300">
                {isTrainer ? trainerInfo?.badge || 'TRAINER' : card.stage || 'POKÉMON'}
              </span>
              {!isTrainer && (
                <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${elMeta.color}`}>
                  {elMeta.icon} {element}
                </span>
              )}
            </div>

            <div className="flex items-baseline justify-between gap-3 border-b border-slate-800 pb-3 mt-1">
              <h2 className="text-2xl md:text-3xl font-black tracking-tight">{card.name}</h2>
              {!isTrainer && (
                <div className="text-right shrink-0">
                  <span className="text-[10px] uppercase text-slate-400 font-bold mr-1">HP</span>
                  <span className="text-2xl font-black text-emerald-400">{card.hp || '70'}</span>
                </div>
              )}
            </div>

            {isTrainer ? (
              <div className="mt-5 space-y-4">
                <div
                  className={`p-4 rounded-2xl bg-gradient-to-br border ${
                    trainerInfo?.accent || 'from-amber-500/20 to-slate-900 border-amber-400/50'
                  }`}
                >
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-300 mb-1.5">
                    Card Effect
                  </p>
                  <p className="text-base font-bold text-white leading-relaxed">
                    {card.description}
                  </p>
                  {trainerInfo?.summary && (
                    <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                      {trainerInfo.summary}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400 uppercase font-bold">Usage</span>
                    <strong className="text-emerald-300">Instant Activation</strong>
                  </div>
                  <div className="bg-slate-950/90 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400 uppercase font-bold">Ends Turn?</span>
                    <strong className="text-amber-300">No (Free Action)</strong>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-emerald-400 mb-1">
                      Counters (×1.5 DMG)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {elMeta.counters.map((c) => (
                        <span
                          key={c}
                          className={`text-[10px] px-2 py-0.5 rounded-md border font-bold ${ELEMENT_MATRIX[c].color}`}
                        >
                          {ELEMENT_MATRIX[c].icon} {c}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-2.5">
                    <span className="block text-[10px] font-bold uppercase text-sky-400 mb-1">
                      Resists (×0.75 DMG)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {elMeta.resists.map((r) => (
                        <span
                          key={r}
                          className={`text-[10px] px-2 py-0.5 rounded-md border font-bold ${ELEMENT_MATRIX[r].color}`}
                        >
                          {ELEMENT_MATRIX[r].icon} {r}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {card.abilities && card.abilities.length > 0 && (
                  <div className="space-y-2">
                    {card.abilities.map((ab) => (
                      <div
                        key={ab.name}
                        className="bg-rose-950/35 border border-rose-500/40 rounded-xl p-3"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-500 text-white">
                            {ab.type || 'Ability'}
                          </span>
                          <strong className="text-sm text-rose-200">{ab.name}</strong>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{ab.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="space-y-2.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Moveset & Energy Costs
                  </p>
                  {(card.attacks || []).map((atk) => {
                    const costs = atk.cost && atk.cost.length > 0 ? atk.cost : ['Colorless'];
                    return (
                      <div
                        key={atk.name}
                        className="bg-slate-950/90 border border-slate-800 hover:border-amber-400/40 rounded-xl p-3.5 transition-colors"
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
                            <strong className="text-base font-black text-white">{atk.name}</strong>
                          </div>
                          <span className="text-xl font-black text-amber-400 shrink-0">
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

                {card.flavorText && (
                  <p className="text-[11px] italic text-slate-400 border-l-2 border-amber-400/50 pl-3">
                    &ldquo;{card.flavorText}&rdquo;
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-5 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>
              Illustrator: <strong className="text-slate-200">{card.illustrator || 'Official TCG'}</strong>
            </span>
            {!isTrainer && (
              <span>
                Retreat Cost: <strong className="text-amber-300">{'⚡'.repeat(Math.max(1, card.retreat ?? 1))}</strong>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};