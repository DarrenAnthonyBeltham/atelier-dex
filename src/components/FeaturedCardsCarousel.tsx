'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { TcgCard } from '@/types/tcg';
import { BattleElement, ELEMENT_MATRIX, resolveCardElement } from '@/lib/elements';

interface FeaturedCardsCarouselProps {
  cards: TcgCard[];
  onSelectCard: (card: TcgCard) => void;
}

const GLOW_COLORS: Record<BattleElement, string> = {
  Fire: 'rgba(227, 53, 13, 0.32)',
  Water: 'rgba(42, 117, 187, 0.36)',
  Grass: 'rgba(34, 197, 94, 0.32)',
  Lightning: 'rgba(255, 203, 5, 0.34)',
  Wind: 'rgba(34, 211, 238, 0.32)',
  Psychic: 'rgba(192, 38, 211, 0.34)',
  Fighting: 'rgba(234, 88, 12, 0.34)',
  Darkness: 'rgba(124, 58, 237, 0.36)',
  Metal: 'rgba(148, 163, 184, 0.32)',
  Dragon: 'rgba(245, 158, 11, 0.36)',
};

const AUTOPLAY_MS = 4000;

function getCircularOffset(index: number, active: number, total: number): number {
  let diff = index - active;
  if (diff > total / 2) diff -= total;
  if (diff < -total / 2) diff += total;
  return diff;
}

export const FeaturedCardsCarousel = ({
  cards,
  onSelectCard,
}: FeaturedCardsCarouselProps) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50 });

  const pointerStartX = useRef<number | null>(null);
  const didDrag = useRef(false);

  const total = cards.length;

  const goNext = useCallback(() => {
    if (total === 0) return;
    setActiveIndex((prev) => (prev + 1) % total);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total === 0) return;
    setActiveIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  useEffect(() => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
  }, [activeIndex]);

  useEffect(() => {
    if (isPaused || total <= 1) return;
    const id = setInterval(goNext, AUTOPLAY_MS);
    return () => clearInterval(id);
  }, [isPaused, total, goNext]);

  if (total === 0) return null;

  const safeIndex = activeIndex % total;
  const activeCard = cards[safeIndex];
  const activeElement = resolveCardElement(activeCard);
  const activeMeta = ELEMENT_MATRIX[activeElement];
  const glowColor = GLOW_COLORS[activeElement];

  const topDamage = Math.max(
    0,
    ...(activeCard.attacks || []).map((a) => {
      const parsed = parseInt(a.damage?.replace(/\D/g, '') || '0', 10);
      return Number.isNaN(parsed) ? 0 : parsed;
    })
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartX.current = e.clientX;
    didDrag.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    if (Math.abs(e.clientX - pointerStartX.current) > 12) {
      didDrag.current = true;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartX.current === null) return;
    const delta = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (delta > 45) goPrev();
    else if (delta < -45) goNext();
  };

  const handleActiveMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - y) * 16,
      ry: (x - 0.5) * 16,
      gx: x * 100,
      gy: y * 100,
    });
  };

  return (
    <div
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        setIsPaused(false);
        setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 });
      }}
      className="relative rounded-3xl bg-[#0B1222] border border-white/10 py-8 px-2 md:px-6 overflow-hidden select-none shadow-[0_24px_70px_rgba(0,0,0,0.6)]"
    >
      <div
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{
          background: `radial-gradient(circle at 50% 44%, ${glowColor} 0%, rgba(7, 11, 20, 0) 64%)`,
        }}
      />

      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[340px] h-[340px] rounded-full border border-white/[0.06]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[480px] h-[480px] rounded-full border border-dashed border-white/[0.04]" />

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartX.current = null;
        }}
        className="relative h-[370px] md:h-[430px] flex items-center justify-center touch-pan-y"
        style={{ perspective: '1200px' }}
      >
        {cards.map((card, index) => {
          const offset = getCircularOffset(index, safeIndex, total);
          const absOffset = Math.abs(offset);
          const isCenter = offset === 0;
          const isVisible = absOffset <= 2;

          const translateX = offset * 195;
          const translateZ = isCenter ? 40 : absOffset === 1 ? -90 : -200;
          const rotateY = offset * -22;
          const scale = isCenter ? 1.05 : absOffset === 1 ? 0.86 : 0.7;
          const opacity = isCenter ? 1 : absOffset === 1 ? 0.72 : absOffset === 2 ? 0.32 : 0;

          const transformStyle = isCenter
            ? `translateX(0px) translateZ(${translateZ}px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${scale})`
            : `translateX(${translateX}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`;

          return (
            <div
              key={card.id}
              onMouseMove={isCenter ? handleActiveMouseMove : undefined}
              onMouseLeave={
                isCenter ? () => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50 }) : undefined
              }
              onClick={() => {
                if (didDrag.current) return;
                if (isCenter) onSelectCard(card);
                else setActiveIndex(index);
              }}
              style={{
                transform: transformStyle,
                opacity,
                zIndex: 20 - absOffset,
                transition: isCenter
                  ? 'transform 160ms ease-out, opacity 500ms ease, filter 500ms ease'
                  : 'transform 650ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease, filter 500ms ease',
                filter: isCenter
                  ? 'brightness(1.04)'
                  : absOffset === 1
                  ? 'brightness(0.75)'
                  : 'brightness(0.5) blur(1px)',
              }}
              className={`absolute w-[225px] md:w-[258px] aspect-[5/7] rounded-2xl overflow-hidden ${
                isVisible ? 'cursor-pointer' : 'pointer-events-none'
              } ${
                isCenter
                  ? 'ring-2 ring-[#FFCB05]/90 shadow-[0_28px_70px_rgba(0,0,0,0.9)]'
                  : 'ring-1 ring-white/15 shadow-[0_18px_40px_rgba(0,0,0,0.75)]'
              }`}
            >
              <Image
                src={card.images.large || card.images.small}
                alt={card.name}
                fill
                sizes="260px"
                draggable={false}
                priority={absOffset <= 1}
                className="object-cover"
              />

              {isCenter && (
                <div
                  className="pointer-events-none absolute inset-0 opacity-35 mix-blend-color-dodge transition-opacity duration-300"
                  style={{
                    background: `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.9), rgba(255,203,5,0.22) 38%, transparent 70%)`,
                  }}
                />
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous card"
          className="absolute left-2 md:left-5 z-30 w-11 h-11 rounded-full bg-[#070B14]/85 hover:bg-[#FFCB05] text-white hover:text-[#070B14] border border-white/15 hover:border-[#FFCB05] backdrop-blur-md flex items-center justify-center shadow-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" className="w-5 h-5">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </button>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next card"
          className="absolute right-2 md:right-5 z-30 w-11 h-11 rounded-full bg-[#070B14]/85 hover:bg-[#FFCB05] text-white hover:text-[#070B14] border border-white/15 hover:border-[#FFCB05] backdrop-blur-md flex items-center justify-center shadow-xl transition-all hover:scale-110 active:scale-95 cursor-pointer"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" className="w-5 h-5">
            <path d="M9 18l6-6-6-6" />
          </svg>
        </button>
      </div>

      <div className="relative z-20 mt-4 flex flex-col items-center gap-4">
        <div className="flex flex-wrap items-center justify-center gap-3 bg-[#070B14]/90 border border-white/10 backdrop-blur-md px-5 py-2.5 rounded-2xl shadow-lg">
          <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${activeMeta.color}`}>
            {activeElement}
          </span>
          <span className="text-base md:text-lg font-black uppercase tracking-tight text-white">
            {activeCard.name}
          </span>
          <span className="h-4 w-px bg-white/15" />
          <span className="text-xs font-extrabold text-emerald-400">
            HP {activeCard.hp || '70'}
          </span>
          {topDamage > 0 && (
            <span className="text-xs font-extrabold text-[#FF7A59]">
              ATK {topDamage}
            </span>
          )}
          <button
            type="button"
            onClick={() => onSelectCard(activeCard)}
            className="ml-1 text-xs font-black uppercase tracking-wider bg-[#FFCB05] hover:bg-[#FFD633] text-[#070B14] px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer"
          >
            Inspect
          </button>
        </div>

        <div className="flex items-center gap-2">
          {cards.map((card, i) => {
            const active = i === safeIndex;
            return (
              <button
                key={card.id}
                type="button"
                aria-label={`View ${card.name}`}
                onClick={() => setActiveIndex(i)}
                className={`relative h-2 rounded-full overflow-hidden transition-all duration-300 cursor-pointer ${
                  active ? 'w-10 bg-slate-800' : 'w-2 bg-slate-700 hover:bg-slate-500'
                }`}
              >
                {active && (
                  <span
                    key={`${safeIndex}-${isPaused}`}
                    className={`absolute inset-y-0 left-0 bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#FFCB05] rounded-full ${
                      isPaused ? 'w-full' : 'animate-carousel-progress'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};