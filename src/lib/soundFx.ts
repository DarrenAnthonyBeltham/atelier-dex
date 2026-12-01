let audioCtx: AudioContext | null = null;
let cachedNoise: AudioBuffer | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoise && cachedNoise.sampleRate === ctx.sampleRate) {
    return cachedNoise;
  }
  const length = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoise = buffer;
  return buffer;
}

function noiseBurst(
  duration: number,
  filterType: BiquadFilterType,
  frequency: number,
  q: number,
  volume: number,
  delay = 0
) {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(frequency, now);
  filter.Q.setValueAtTime(q, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + Math.min(0.008, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  src.start(now);
  src.stop(now + duration + 0.02);
}

function tone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  volume = 0.1,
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

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const soundFx = {
  cardPlay: () => {
    noiseBurst(0.038, 'bandpass', 2400, 1.4, 0.16, 0);
    noiseBurst(0.055, 'lowpass', 480, 0.8, 0.14, 0.018);
    tone(145, 0.06, 'sine', 0.18, 48, 0.018);
  },
  summon: () => {
    noiseBurst(0.045, 'bandpass', 2600, 1.2, 0.18, 0);
    noiseBurst(0.08, 'lowpass', 380, 0.9, 0.2, 0.025);
    tone(125, 0.09, 'sine', 0.22, 40, 0.025);
    tone(330, 0.16, 'sine', 0.055, 495, 0.04);
  },
  energy: () => {
    tone(520, 0.11, 'sine', 0.09, 780, 0);
    tone(780, 0.16, 'triangle', 0.07, 1170, 0.07);
  },
  defend: () => {
    noiseBurst(0.09, 'bandpass', 1200, 2.2, 0.1, 0);
    tone(290, 0.24, 'sine', 0.12, 580, 0.02);
    tone(580, 0.26, 'triangle', 0.08, 870, 0.09);
  },
  heal: () => {
    tone(523.25, 0.14, 'sine', 0.08, undefined, 0);
    tone(659.25, 0.14, 'sine', 0.08, undefined, 0.09);
    tone(783.99, 0.22, 'sine', 0.09, undefined, 0.18);
  },
  attack: (isCounter = false) => {
    noiseBurst(0.14, 'bandpass', isCounter ? 1600 : 1100, 0.9, 0.22, 0);
    tone(isCounter ? 190 : 150, 0.18, 'sawtooth', 0.12, 46, 0.02);
    tone(isCounter ? 540 : 340, 0.14, 'triangle', 0.08, 110, 0.05);
    if (isCounter) {
      tone(880, 0.18, 'sine', 0.08, 1320, 0.1);
    }
  },
  ko: () => {
    noiseBurst(0.28, 'lowpass', 620, 0.7, 0.28, 0);
    tone(140, 0.38, 'sawtooth', 0.15, 32, 0.02);
    tone(95, 0.44, 'sine', 0.2, 26, 0.06);
  },
  victory: () => {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) =>
      tone(n, 0.24, 'triangle', 0.1, undefined, i * 0.11)
    );
  },
};