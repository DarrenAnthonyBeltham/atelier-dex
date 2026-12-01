'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';

interface StadiumLoaderProps {
  title?: string;
  subtitle?: string;
}

const TIPS = [
  'Wind Pokémon counter Grass & Fighting types for 1.5× damage.',
  'Use Aegis Guard to project a 3D shield and cut the next hit by 50%.',
  'Trainer cards are free actions and never end your turn.',
  'Right-click or hover Info on any card to inspect abilities & counters.',
];

export const StadiumLoader = ({
  title = 'Synchronizing Stadium',
  subtitle = 'Connecting to Battle Arena & shuffling decks...',
}: StadiumLoaderProps) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [tipIndex, setTipIndex] = useState(0);

  useEffect(() => {
    setTipIndex(Math.floor(Math.random() * TIPS.length));
    const interval = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % TIPS.length);
    }, 3200);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.to('.loader-ring-outer', {
        rotation: 360,
        duration: 4.5,
        repeat: -1,
        ease: 'none',
      });
      gsap.to('.loader-ring-inner', {
        rotation: -360,
        duration: 2.8,
        repeat: -1,
        ease: 'none',
      });
      gsap.to('.loader-ball', {
        scale: 1.08,
        duration: 0.9,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
      });
      gsap.fromTo(
        '.loader-sweep',
        { xPercent: -100 },
        { xPercent: 220, duration: 1.6, repeat: -1, ease: 'power2.inOut' }
      );
    }, containerRef);

    return () => ctx.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="min-h-[75vh] w-full flex flex-col items-center justify-center px-4 text-center select-none"
    >
      <div className="relative w-36 h-36 flex items-center justify-center mb-8">
        <div className="loader-ring-outer absolute inset-0 rounded-full border-2 border-dashed border-[#FFCB05]/40" />
        <div className="loader-ring-inner absolute inset-3 rounded-full border-2 border-t-[#E3350D] border-r-transparent border-b-[#2A75BB] border-l-transparent" />
        <div className="loader-ball relative w-20 h-20 rounded-full shadow-[0_0_40px_rgba(227,53,13,0.45)]">
          <svg viewBox="0 0 100 100" fill="none" className="w-full h-full">
            <path d="M50 6A44 44 0 0 1 94 50H66A16 16 0 0 0 34 50H6A44 44 0 0 1 50 6Z" fill="#E3350D" />
            <path d="M6 50H34A16 16 0 0 0 66 50H94A44 44 0 0 1 6 50Z" fill="#F8FAFC" />
            <circle cx="50" cy="50" r="44" stroke="#070B14" strokeWidth="6" />
            <line x1="6" y1="50" x2="34" y2="50" stroke="#070B14" strokeWidth="6" />
            <line x1="66" y1="50" x2="94" y2="50" stroke="#070B14" strokeWidth="6" />
            <circle cx="50" cy="50" r="14" fill="#070B14" stroke="#070B14" strokeWidth="5" />
            <circle cx="50" cy="50" r="6" fill="#FFCB05" />
          </svg>
        </div>
      </div>

      <p className="text-[11px] font-black uppercase tracking-[0.28em] text-[#FFCB05] mb-2">
        Atelier Dex Stadium
      </p>
      <h2 className="text-2xl md:text-3xl font-black uppercase tracking-tight text-white">
        {title}
      </h2>
      <p className="text-sm text-slate-400 mt-1.5 max-w-md">{subtitle}</p>

      <div className="w-64 h-1.5 bg-slate-800 rounded-full overflow-hidden mt-6 relative">
        <div className="loader-sweep absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-r from-[#E3350D] via-[#FFCB05] to-[#2A75BB]" />
      </div>

      <div className="mt-8 max-w-md bg-[#0D1426] border border-white/10 rounded-xl px-4 py-3 text-xs text-slate-300">
        <span className="font-black uppercase tracking-wider text-[#FFCB05] mr-2">Tip</span>
        {TIPS[tipIndex]}
      </div>
    </div>
  );
};