'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { CoinFlipEvent } from '@/types/tcg';

interface CoinFlipModalProps {
  coinFlip: CoinFlipEvent | null | undefined;
}

function createCoinFaceTexture(side: 'HEADS' | 'TAILS'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const cx = 256;
  const cy = 256;

  const grad = ctx.createRadialGradient(cx, cy, 40, cx, cy, 250);
  if (side === 'HEADS') {
    grad.addColorStop(0, '#FFE45E');
    grad.addColorStop(0.7, '#FFCB05');
    grad.addColorStop(1, '#B45309');
  } else {
    grad.addColorStop(0, '#93C5FD');
    grad.addColorStop(0.7, '#2A75BB');
    grad.addColorStop(1, '#1E3A8A');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.lineWidth = 18;
  ctx.strokeStyle = side === 'HEADS' ? '#FFFBEB' : '#E0F2FE';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 150, Math.PI, 0);
  ctx.fillStyle = side === 'HEADS' ? '#E3350D' : '#1E293B';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 150, 0, Math.PI);
  ctx.fillStyle = '#F8FAFC';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx - 150, cy);
  ctx.lineTo(cx + 150, cy);
  ctx.lineWidth = 22;
  ctx.strokeStyle = '#070B14';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 150, 0, Math.PI * 2);
  ctx.lineWidth = 14;
  ctx.strokeStyle = '#070B14';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fillStyle = '#070B14';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fillStyle = side === 'HEADS' ? '#FFCB05' : '#38BDF8';
  ctx.fill();

  ctx.fillStyle = '#070B14';
  ctx.font = '900 44px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(side, cx, 466);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export const CoinFlipModal = ({ coinFlip }: CoinFlipModalProps) => {
  const [activeFlip, setActiveFlip] = useState<CoinFlipEvent | null>(null);
  const [landed, setLanded] = useState(false);
  const lastIdRef = useRef<string | null>(null);
  const mountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!coinFlip || coinFlip.id === lastIdRef.current) return;
    lastIdRef.current = coinFlip.id;
    setActiveFlip(coinFlip);
    setLanded(false);

    const dismissTimer = setTimeout(() => {
      setActiveFlip(null);
    }, 2400);

    return () => clearTimeout(dismissTimer);
  }, [coinFlip?.id]);

  useEffect(() => {
    if (!activeFlip || !mountRef.current) return;

    const container = mountRef.current;
    const width = 260;
    const height = 220;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0, 5.2);

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);
    const keyLight = new THREE.DirectionalLight(0xfff3c4, 1.6);
    keyLight.position.set(3, 5, 5);
    scene.add(keyLight);

    const headsTex = createCoinFaceTexture('HEADS');
    const tailsTex = createCoinFaceTexture('TAILS');

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xffcb05,
      metalness: 0.75,
      roughness: 0.25,
    });
    const headsMat = new THREE.MeshStandardMaterial({
      map: headsTex,
      metalness: 0.3,
      roughness: 0.3,
    });
    const tailsMat = new THREE.MeshStandardMaterial({
      map: tailsTex,
      metalness: 0.3,
      roughness: 0.3,
    });

    const coinGeo = new THREE.CylinderGeometry(1.35, 1.35, 0.16, 48);
    const coin = new THREE.Mesh(coinGeo, [rimMat, headsMat, tailsMat]);
    coin.rotation.x = Math.PI / 2;
    scene.add(coin);

    const startTime = performance.now();
    const spinDuration = 1150;
    const targetX = activeFlip.result === 'HEADS' ? Math.PI / 2 + Math.PI * 8 : Math.PI / 2 + Math.PI * 9;
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / spinDuration);
      const easeOut = 1 - Math.pow(1 - t, 3);

      coin.rotation.x = THREE.MathUtils.lerp(Math.PI / 2, targetX, easeOut);
      coin.position.y = Math.sin(t * Math.PI) * 1.15;
      coin.rotation.z = Math.sin(t * Math.PI * 2) * 0.22 * (1 - t);

      if (t >= 1) {
        setLanded(true);
      }

      renderer.render(scene, camera);
      if (elapsed < 2350) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      coinGeo.dispose();
      rimMat.dispose();
      headsMat.dispose();
      tailsMat.dispose();
      headsTex.dispose();
      tailsTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [activeFlip?.id]);

  if (!activeFlip) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#03060D]/55 backdrop-blur-xs p-4">
      <div className="bg-[#090F1D]/95 border-2 border-[#FFCB05]/70 rounded-3xl px-8 py-6 text-center shadow-[0_28px_80px_rgba(0,0,0,0.9)] max-w-sm w-full">
        <p className="text-[10px] font-black uppercase tracking-[0.26em] text-[#FFCB05]">
          {activeFlip.reason}
        </p>

        <div ref={mountRef} className="mx-auto my-2 flex items-center justify-center w-[260px] h-[220px]" />

        <div className={`transition-all duration-300 ${landed ? 'opacity-100 scale-100' : 'opacity-40 scale-95'}`}>
          <span
            className={`inline-block px-4 py-1 rounded-full text-xs font-black uppercase tracking-[0.22em] mb-2 ${
              activeFlip.result === 'HEADS'
                ? 'bg-[#FFCB05] text-[#070B14]'
                : 'bg-[#2A75BB] text-white'
            }`}
          >
            {activeFlip.result}
          </span>
          <p className="text-base font-black text-white">{activeFlip.winnerLabel}</p>
        </div>
      </div>
    </div>
  );
};