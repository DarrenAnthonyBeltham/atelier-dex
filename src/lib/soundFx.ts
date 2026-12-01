let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.12,
  endFreq?: number,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

export const soundFx = {
  cardPlay: () => {
    tone(320, 0.08, 'triangle', 0.1, 520);
  },
  energy: () => {
    tone(440, 0.12, 'sine', 0.1, 880);
    tone(660, 0.15, 'triangle', 0.08, 1100, 0.08);
  },
  defend: () => {
    tone(260, 0.25, 'sine', 0.14, 520);
    tone(520, 0.3, 'triangle', 0.1, 780, 0.1);
  },
  heal: () => {
    tone(523, 0.12, 'sine', 0.1, 659);
    tone(659, 0.12, 'sine', 0.1, 784, 0.1);
    tone(784, 0.2, 'sine', 0.1, 1046, 0.2);
  },
  attack: (isCounter = false) => {
    tone(isCounter ? 220 : 180, 0.22, 'sawtooth', 0.14, 55);
    tone(isCounter ? 620 : 400, 0.18, 'square', 0.08, 120, 0.05);
    if (isCounter) tone(880, 0.2, 'triangle', 0.1, 1320, 0.12);
  },
  ko: () => {
    tone(160, 0.45, 'sawtooth', 0.18, 32);
    tone(110, 0.5, 'square', 0.12, 28, 0.08);
  },
  victory: () => {
    [523, 659, 784, 1046].forEach((n, i) => tone(n, 0.22, 'triangle', 0.12, undefined, i * 0.11));
  },
};