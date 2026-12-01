'use client';

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { BattleEvent } from '@/types/tcg';

interface BattleVfxCanvasProps {
  event: BattleEvent | null;
  myPlayerId: 'player1' | 'player2';
}

const ELEMENT_COLORS: Record<string, number> = {
  Fire: 0xff5500,
  Water: 0x00b4ff,
  Lightning: 0xffd700,
  Grass: 0x22c55e,
  Wind: 0x22d3ee,
  Psychic: 0xc026d3,
  Fighting: 0xea580c,
  Darkness: 0x7c3aed,
  Metal: 0x94a3b8,
  Dragon: 0xf59e0b,
  Fairy: 0xf472b6,
  Colorless: 0x38bdf8,
};

export const BattleVfxCanvas = ({ event, myPlayerId }: BattleVfxCanvasProps) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const lastPlayedId = useRef<string | null>(null);

  useEffect(() => {
    if (!event || event.id === lastPlayedId.current) return;
    lastPlayedId.current = event.id;

    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.z = 8;

    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const colorHex = ELEMENT_COLORS[event.element] ?? 0xfbbf24;
    const actorIsMe = event.actorId === myPlayerId;
    const targetIsMe = event.targetId === myPlayerId;

    const startY = actorIsMe ? -1.45 : 1.45;
    const targetY = targetIsMe ? -1.45 : 1.45;

    const disposables: Array<{ dispose: () => void }> = [];
    const startTime = performance.now();
    let rafId = 0;

    if (event.type === 'SUMMON') {
      const duration = 1100;
      const ring1Geo = new THREE.TorusGeometry(1.15, 0.05, 16, 48);
      const ring1Mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
      ring1.position.set(0, startY, 0);
      ring1.rotation.x = Math.PI * 0.35;
      scene.add(ring1);

      const ring2Geo = new THREE.TorusGeometry(1.55, 0.03, 12, 6);
      const ring2Mat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.9 });
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.position.set(0, startY, 0);
      ring2.rotation.x = Math.PI * 0.35;
      scene.add(ring2);

      const pillarGeo = new THREE.CylinderGeometry(0.65, 1.1, 4.5, 24, 1, true);
      const pillarMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(0, startY + 0.6, -0.3);
      scene.add(pillar);

      const sparkCount = 90;
      const pos = new Float32Array(sparkCount * 3);
      const angles = new Float32Array(sparkCount);
      for (let i = 0; i < sparkCount; i++) {
        angles[i] = Math.random() * Math.PI * 2;
        pos[i * 3] = Math.cos(angles[i]) * 0.6;
        pos[i * 3 + 1] = startY;
        pos[i * 3 + 2] = Math.sin(angles[i]) * 0.6;
      }
      const sGeo = new THREE.BufferGeometry();
      sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const sMat = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.14,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
      });
      const sparks = new THREE.Points(sGeo, sMat);
      scene.add(sparks);

      disposables.push(ring1Geo, ring1Mat, ring2Geo, ring2Mat, pillarGeo, pillarMat, sGeo, sMat);

      const animateSummon = (now: number) => {
        const t = (now - startTime) / duration;
        if (t >= 1) {
          cleanup();
          return;
        }
        ring1.scale.setScalar(0.3 + t * 1.45);
        ring1.rotation.z += 0.12;
        ring2.scale.setScalar(0.2 + t * 1.6);
        ring2.rotation.z -= 0.09;
        ring1Mat.opacity = 1 - t;
        ring2Mat.opacity = 1 - t;

        pillar.scale.set(1 - t * 0.5, 0.5 + t * 1.2, 1 - t * 0.5);
        pillarMat.opacity = Math.sin(t * Math.PI) * 0.45;

        const attr = sGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sparkCount; i++) {
          const r = 0.6 + t * 2.2;
          attr.setXYZ(i, Math.cos(angles[i] + t * 3) * r, startY - 0.3 + t * 2.1, Math.sin(angles[i]) * r);
        }
        attr.needsUpdate = true;
        sMat.opacity = 1 - t;

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animateSummon);
      };
      rafId = requestAnimationFrame(animateSummon);
    } else if (event.type === 'DEFEND') {
      const duration = 1250;
      const domeGeo = new THREE.IcosahedronGeometry(1.55, 1);
      const domeMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.95,
      });
      const dome = new THREE.Mesh(domeGeo, domeMat);
      dome.position.set(0, startY, 0);
      scene.add(dome);

      const innerGeo = new THREE.OctahedronGeometry(1.15, 1);
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        wireframe: true,
        transparent: true,
        opacity: 0.7,
      });
      const inner = new THREE.Mesh(innerGeo, innerMat);
      inner.position.set(0, startY, 0);
      scene.add(inner);

      const waveGeo = new THREE.RingGeometry(0.4, 0.58, 6);
      const waveMat = new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      });
      const wave = new THREE.Mesh(waveGeo, waveMat);
      wave.position.set(0, startY, 0.3);
      scene.add(wave);

      disposables.push(domeGeo, domeMat, innerGeo, innerMat, waveGeo, waveMat);

      const animateDefend = (now: number) => {
        const t = (now - startTime) / duration;
        if (t >= 1) {
          cleanup();
          return;
        }
        const scale = 0.35 + Math.sin(Math.min(t * 2, 1) * Math.PI * 0.5) * 0.8;
        dome.scale.setScalar(scale);
        inner.scale.setScalar(scale * 0.9);
        dome.rotation.y += 0.06;
        dome.rotation.x += 0.03;
        inner.rotation.y -= 0.09;
        wave.scale.setScalar(1 + t * 5.2);
        wave.rotation.z += 0.04;
        domeMat.opacity = (1 - t) * 0.95;
        innerMat.opacity = (1 - t) * 0.75;
        waveMat.opacity = (1 - t) * 0.85;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animateDefend);
      };
      rafId = requestAnimationFrame(animateDefend);
    } else if (event.type === 'ENERGY' || event.type === 'HEAL' || event.type === 'TRAINER') {
      const duration = 1150;
      const fxColor = event.type === 'HEAL' ? 0x34d399 : event.type === 'ENERGY' ? 0xfacc15 : colorHex;
      const count = 120;
      const positions = new Float32Array(count * 3);
      const angles = new Float32Array(count);
      const speeds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        angles[i] = (i / count) * Math.PI * 8;
        speeds[i] = 0.8 + Math.random() * 1.3;
        positions[i * 3] = Math.cos(angles[i]) * 1.25;
        positions[i * 3 + 1] = targetY - 1.1 + Math.random() * 0.5;
        positions[i * 3 + 2] = Math.sin(angles[i]) * 1.25;
      }

      const pGeo = new THREE.BufferGeometry();
      pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const pMat = new THREE.PointsMaterial({
        color: fxColor,
        size: 0.18,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
      });
      const points = new THREE.Points(pGeo, pMat);
      scene.add(points);

      const haloGeo = new THREE.TorusGeometry(1.0, 0.04, 12, 48);
      const haloMat = new THREE.MeshBasicMaterial({ color: fxColor, transparent: true, opacity: 0.9 });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(0, targetY, 0);
      halo.rotation.x = Math.PI * 0.4;
      scene.add(halo);

      disposables.push(pGeo, pMat, haloGeo, haloMat);

      const animateHelix = (now: number) => {
        const t = (now - startTime) / duration;
        if (t >= 1) {
          cleanup();
          return;
        }
        const posAttr = pGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < count; i++) {
          const a = angles[i] + t * 9;
          const radius = (1 - t * 0.55) * 1.35;
          posAttr.setXYZ(
            i,
            Math.cos(a) * radius,
            targetY - 1.0 + t * 2.8 * speeds[i],
            Math.sin(a) * radius
          );
        }
        posAttr.needsUpdate = true;
        pMat.opacity = 1 - t;
        halo.scale.setScalar(0.5 + t * 1.8);
        halo.rotation.z += 0.1;
        haloMat.opacity = 1 - t;
        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animateHelix);
      };
      rafId = requestAnimationFrame(animateHelix);
    } else {
      const duration = event.type === 'KO' ? 1600 : 1350;
      const impactPhase = 0.34;

      const beamLength = Math.abs(targetY - startY);
      const beamGeo = new THREE.CylinderGeometry(0.18, 0.45, beamLength, 16, 1, true);
      const beamMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, (startY + targetY) / 2, 0.3);
      scene.add(beam);

      const orbGeo = new THREE.IcosahedronGeometry(0.5, 1);
      const orbMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        wireframe: event.element === 'Lightning' || event.element === 'Wind',
        transparent: true,
        opacity: 1,
      });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      orb.position.set(0, startY, 0.5);
      scene.add(orb);

      const ringGeo = new THREE.RingGeometry(0.25, 0.5, 36);
      const ringMat = new THREE.MeshBasicMaterial({
        color: event.isSuperEffective ? 0xfef08a : colorHex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(0, targetY, 0.25);
      scene.add(ring);

      const ring2Geo = new THREE.RingGeometry(0.15, 0.32, 36);
      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      });
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.position.set(0, targetY, 0.3);
      scene.add(ring2);

      let shieldMesh: THREE.Mesh | null = null;
      let shieldMat: THREE.MeshBasicMaterial | null = null;
      if (event.wasBlocked) {
        const sGeo = new THREE.IcosahedronGeometry(1.5, 1);
        shieldMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          wireframe: true,
          transparent: true,
          opacity: 0,
        });
        shieldMesh = new THREE.Mesh(sGeo, shieldMat);
        shieldMesh.position.set(0, targetY, 0.45);
        scene.add(shieldMesh);
        disposables.push(sGeo, shieldMat);
      }

      const particleCount = event.type === 'KO' ? 240 : 160;
      const positions = new Float32Array(particleCount * 3);
      const velocities: THREE.Vector3[] = [];
      for (let i = 0; i < particleCount; i++) {
        positions[i * 3] = 0;
        positions[i * 3 + 1] = targetY;
        positions[i * 3 + 2] = 0;
        const speed = (event.type === 'KO' ? 0.19 : 0.13) * (0.35 + Math.random());
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI;
        velocities.push(
          new THREE.Vector3(
            Math.sin(phi) * Math.cos(theta) * speed,
            Math.cos(phi) * speed,
            Math.sin(phi) * Math.sin(theta) * speed
          )
        );
      }

      const burstGeo = new THREE.BufferGeometry();
      burstGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const burstMat = new THREE.PointsMaterial({
        color: colorHex,
        size: event.isSuperEffective || event.type === 'KO' ? 0.24 : 0.18,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      });
      const burst = new THREE.Points(burstGeo, burstMat);
      scene.add(burst);

      disposables.push(
        beamGeo,
        beamMat,
        orbGeo,
        orbMat,
        ringGeo,
        ringMat,
        ring2Geo,
        ring2Mat,
        burstGeo,
        burstMat
      );

      const animateAttack = (now: number) => {
        const t = (now - startTime) / duration;
        if (t >= 1) {
          cleanup();
          return;
        }

        if (t < impactPhase) {
          const p = t / impactPhase;
          const ease = p * p;
          orb.position.y = THREE.MathUtils.lerp(startY, targetY, ease);
          orb.position.z = Math.sin(p * Math.PI) * 1.6;
          orb.rotation.x += 0.28;
          orb.rotation.y += 0.28;
          orb.scale.setScalar(1 + p * 0.6);
          beamMat.opacity = Math.sin(p * Math.PI) * 0.65;
          beam.rotation.y += 0.2;
        } else {
          orb.visible = false;
          beamMat.opacity = Math.max(0, (1 - (t - impactPhase) * 3.5) * 0.5);
          const bt = (t - impactPhase) / (1 - impactPhase);

          camera.position.x = (Math.random() - 0.5) * (1 - bt) * (event.type === 'KO' ? 0.45 : 0.22);
          camera.position.y = (Math.random() - 0.5) * (1 - bt) * (event.type === 'KO' ? 0.45 : 0.22);

          ring.scale.setScalar(1 + bt * (event.type === 'KO' ? 10 : 7));
          ringMat.opacity = (1 - bt) * 0.95;

          ring2.scale.setScalar(0.6 + bt * (event.type === 'KO' ? 13 : 8.5));
          ring2Mat.opacity = (1 - bt) * 0.8;

          burstMat.opacity = 1 - bt;
          const posAttr = burstGeo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < particleCount; i++) {
            const v = velocities[i];
            posAttr.setXYZ(i, posAttr.getX(i) + v.x, posAttr.getY(i) + v.y, posAttr.getZ(i) + v.z);
          }
          posAttr.needsUpdate = true;

          if (shieldMesh && shieldMat) {
            shieldMesh.rotation.y += 0.09;
            shieldMat.opacity = (1 - bt) * 0.95;
          }
        }

        renderer.render(scene, camera);
        rafId = requestAnimationFrame(animateAttack);
      };

      rafId = requestAnimationFrame(animateAttack);
    }

    function cleanup() {
      cancelAnimationFrame(rafId);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (container && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    }

    return cleanup;
  }, [event, myPlayerId]);

  return (
    <div
      ref={mountRef}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden rounded-2xl"
    />
  );
};