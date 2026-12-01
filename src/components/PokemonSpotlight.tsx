'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import * as THREE from 'three';
import gsap from 'gsap';
import { PokemonSpotlightData } from '@/types/tcg';
import { BattleElement, ELEMENT_MATRIX } from '@/lib/elements';

const THREE_COLORS: Record<string, number> = {
  Fire: 0xe3350d,
  Water: 0x38bdf8,
  Grass: 0x22c55e,
  Lightning: 0xffcb05,
  Wind: 0x22d3ee,
  Psychic: 0xd946ef,
  Fighting: 0xea580c,
  Darkness: 0x8b5cf6,
  Metal: 0x94a3b8,
  Dragon: 0xf59e0b,
};

export const PokemonSpotlight = () => {
  const [data, setData] = useState<PokemonSpotlightData | null>(null);
  const [loading, setLoading] = useState(true);
  const [shuffling, setShuffling] = useState(false);

  const canvasMountRef = useRef<HTMLDivElement>(null);
  const cardStageRef = useRef<HTMLDivElement>(null);

  const fetchSpotlight = useCallback(async (exclude?: string) => {
    setShuffling(true);
    try {
      const qs = exclude ? `?exclude=${encodeURIComponent(exclude)}` : '';
      const res = await fetch(`/api/pokemon-spotlight${qs}`);
      if (res.ok) {
        const json = await res.json();
        if (json.spotlight) setData(json.spotlight);
      }
    } finally {
      setLoading(false);
      setShuffling(false);
    }
  }, []);

  useEffect(() => {
    fetchSpotlight();
  }, [fetchSpotlight]);

  useEffect(() => {
    if (!data || !cardStageRef.current) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.spotlight-art',
        { y: 24, opacity: 0, scale: 0.9 },
        { y: 0, opacity: 1, scale: 1, duration: 0.7, ease: 'power3.out' }
      );
      gsap.to('.spotlight-art', {
        y: -10,
        duration: 2.6,
        yoyo: true,
        repeat: -1,
        ease: 'sine.inOut',
        delay: 0.7,
      });
      gsap.fromTo(
        '.spotlight-stagger',
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.55, stagger: 0.07, ease: 'power2.out' }
      );
      gsap.fromTo(
        '.spotlight-stat-fill',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.8, stagger: 0.08, ease: 'power3.out', transformOrigin: 'left center' }
      );
    }, cardStageRef);

    return () => ctx.revert();
  }, [data?.pokedexId]);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container || !data) return;

    const width = container.clientWidth || 600;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 7.5;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const accent = THREE_COLORS[data.element] ?? 0xffcb05;

    const torusGeo = new THREE.TorusGeometry(2.3, 0.025, 16, 80);
    const torusMat = new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.4,
    });
    const torus = new THREE.Mesh(torusGeo, torusMat);
    torus.rotation.x = Math.PI * 0.36;
    scene.add(torus);

    const crystals: THREE.Mesh[] = [];
    const crystalGeo = new THREE.OctahedronGeometry(0.18, 0);
    const crystalMat = new THREE.MeshBasicMaterial({
      color: accent,
      wireframe: true,
      transparent: true,
      opacity: 0.65,
    });

    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(crystalGeo, crystalMat);
      const angle = (i / 14) * Math.PI * 2;
      const radius = 2.6 + (i % 3) * 0.65;
      mesh.position.set(Math.cos(angle) * radius, (Math.random() - 0.5) * 2.8, Math.sin(angle) * radius - 1);
      scene.add(mesh);
      crystals.push(mesh);
    }

    let rafId = 0;
    const animate = (t: number) => {
      const s = t * 0.001;
      torus.rotation.z = s * 0.35;
      torus.rotation.y = Math.sin(s * 0.4) * 0.25;
      crystals.forEach((m, i) => {
        m.rotation.x = s * 0.7 + i;
        m.rotation.y = s * 0.9 + i;
        m.position.y += Math.sin(s * 1.4 + i) * 0.0025;
      });
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      torusGeo.dispose();
      torusMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [data?.element, data?.pokedexId]);

  if (loading || !data) {
    return (
      <div className="h-[380px] rounded-3xl bg-[#0B1222] border border-white/10 animate-pulse" />
    );
  }

  const elKey = (data.element in ELEMENT_MATRIX ? data.element : 'Fire') as BattleElement;
  const elMeta = ELEMENT_MATRIX[elKey];

  const statRows = [
    { label: 'HP', val: data.stats.hp, color: 'from-emerald-500 to-emerald-300' },
    { label: 'ATK', val: data.stats.attack, color: 'from-[#E3350D] to-orange-400' },
    { label: 'DEF', val: data.stats.defense, color: 'from-[#2A75BB] to-sky-400' },
    { label: 'SPD', val: data.stats.speed, color: 'from-[#FFCB05] to-amber-300' },
  ];

  return (
    <section
      ref={cardStageRef}
      className="relative rounded-3xl overflow-hidden bg-[#0B1222] border border-white/10 shadow-[0_24px_70px_rgba(0,0,0,0.6)]"
    >
      <div
        ref={canvasMountRef}
        className="pointer-events-none absolute inset-0 opacity-85"
      />

      <div className="relative z-10 p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-5 flex items-center justify-center gap-4">
          <div className="spotlight-art relative w-44 h-44 md:w-56 md:h-56 shrink-0 drop-shadow-[0_20px_40px_rgba(0,0,0,0.85)]">
            {data.artwork && (
              <Image
                src={data.artwork}
                alt={data.name}
                fill
                sizes="230px"
                className="object-contain"
              />
            )}
          </div>

          {data.card.image && (
            <div className="spotlight-stagger hidden sm:block relative w-32 aspect-[5/7] rounded-xl overflow-hidden border-2 border-[#FFCB05]/70 shadow-2xl rotate-3 shrink-0">
              <Image
                src={data.card.image}
                alt={data.card.name}
                fill
                sizes="140px"
                className="object-cover"
              />
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-4">
          <div className="spotlight-stagger flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-black px-2.5 py-1 rounded-md bg-[#070B14] border border-white/10 text-slate-300">
                #{String(data.pokedexId).padStart(3, '0')}
              </span>
              <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-md border ${elMeta.color}`}>
                {elMeta.icon} {elKey}
              </span>
              <span className="text-xs font-bold text-slate-400">{data.genus}</span>
            </div>

            <button
              type="button"
              disabled={shuffling}
              onClick={() => fetchSpotlight(data.name)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#070B14] hover:bg-[#FFCB05] text-[#FFCB05] hover:text-[#070B14] border border-[#FFCB05]/45 text-xs font-black uppercase tracking-wider transition-all cursor-pointer disabled:opacity-50"
            >
              {shuffling ? 'Scanning...' : 'Random Pokémon ↻'}
            </button>
          </div>

          <div className="spotlight-stagger">
            <h2 className="text-3xl md:text-4xl font-black uppercase tracking-tight text-white">
              {data.name}
            </h2>
            <p className="text-sm text-slate-300 mt-2 leading-relaxed">{data.lore}</p>
          </div>

          <div className="spotlight-stagger grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-[#070B14]/85 border border-white/10 rounded-xl p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">Illustrator</span>
              <strong className="text-[#FFCB05] truncate block">{data.card.illustrator}</strong>
            </div>
            <div className="bg-[#070B14]/85 border border-white/10 rounded-xl p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">TCG Set</span>
              <strong className="text-white truncate block">{data.card.setName}</strong>
            </div>
            <div className="bg-[#070B14]/85 border border-white/10 rounded-xl p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">Height</span>
              <strong className="text-white">{data.heightMeters} m</strong>
            </div>
            <div className="bg-[#070B14]/85 border border-white/10 rounded-xl p-2.5">
              <span className="block text-[10px] font-bold uppercase text-slate-500">Weight</span>
              <strong className="text-white">{data.weightKg} kg</strong>
            </div>
          </div>

          <div className="spotlight-stagger grid grid-cols-2 gap-3 pt-1">
            {statRows.map((row) => (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px] font-black">
                  <span className="text-slate-400">{row.label}</span>
                  <span className="text-white">{row.val}</span>
                </div>
                <div className="w-full h-2 bg-[#070B14] rounded-full overflow-hidden border border-white/5">
                  <div
                    className={`spotlight-stat-fill h-full rounded-full bg-gradient-to-r ${row.color}`}
                    style={{ width: `${Math.min(100, Math.round((row.val / 160) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};