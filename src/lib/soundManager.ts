import { ParsedMove } from '@/types/chess';

export type SoundType =
  | 'move'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'game-end'
  | 'illegal';

const MUTE_STORAGE_KEY = 'chess-review-muted';

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;
const muteListeners = new Set<() => void>();

/**
 * Lazily initializes and resumes the singleton AudioContext on user interaction.
 */
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;

  try {
    if (!audioCtx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      audioCtx = new AudioCtx();
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {});
    }

    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Returns a cached white-noise AudioBuffer to prevent allocation lag during rapid scrubbing.
 */
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }

  const length = Math.floor(ctx.sampleRate * 0.15);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

/**
 * Reads the persisted mute state from localStorage (defaults to false / unmuted).
 */
export function isMuted(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Updates and persists the mute preference, notifying any subscribed UI components.
 */
export function setMuted(muted: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  muteListeners.forEach((listener) => listener());
}

/**
 * Subscription helper for React's useSyncExternalStore (hydration-safe).
 */
export function subscribeMute(listener: () => void): () => void {
  muteListeners.add(listener);
  return () => {
    muteListeners.delete(listener);
  };
}

/**
 * Synthesizes a warm wooden piece placement thock at offset `delaySec`.
 */
function synthMoveThock(ctx: AudioContext, delaySec = 0, gainScale = 1): void {
  const t = ctx.currentTime + delaySec;

  // Low-pass filtered noise burst (~35ms)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(750, t);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.28 * gainScale, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(t);
  noise.stop(t + 0.04);

  // Warm wooden body pitch drop (190Hz -> 95Hz)
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(190, t);
  osc.frequency.exponentialRampToValueAtTime(95, t + 0.045);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.32 * gainScale, t);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.055);
}

/**
 * Synthesizes a punchier, crisper wooden capture slap.
 */
function synthCapture(ctx: AudioContext): void {
  const t = ctx.currentTime;

  // Higher-energy bandpass noise burst (~50ms)
  const noise = ctx.createBufferSource();
  noise.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1150, t);
  filter.Q.setValueAtTime(1.1, t);

  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.45, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(t);
  noise.stop(t + 0.055);

  // Sharper pitch transient (260Hz -> 110Hz)
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(260, t);
  osc.frequency.exponentialRampToValueAtTime(110, t + 0.055);

  const oscGain = ctx.createGain();
  oscGain.gain.setValueAtTime(0.38, t);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

  osc.connect(oscGain);
  oscGain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + 0.065);
}

/**
 * Synthesizes a short bell/metallic alert ping for checks.
 */
function synthCheckPing(ctx: AudioContext): void {
  const t = ctx.currentTime;
  const freqs = [880, 1320];

  freqs.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(idx === 0 ? 0.16 : 0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.14);
  });
}

/**
 * Synthesizes a bright ascending 2-note promotion chime.
 */
function synthPromoteChime(ctx: AudioContext): void {
  const notes = [
    { freq: 523.25, delay: 0 }, // C5
    { freq: 783.99, delay: 0.07 }, // G5
  ];

  notes.forEach(({ freq, delay }) => {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, t);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  });
}

/**
 * Synthesizes a warm 2-note resolution chord for game end.
 */
function synthGameEnd(ctx: AudioContext): void {
  const t = ctx.currentTime;
  const notes = [
    { freq: 440, delay: 0, dur: 0.28 }, // A4
    { freq: 554.37, delay: 0.06, dur: 0.3 }, // C#5
    { freq: 659.25, delay: 0.12, dur: 0.32 }, // E5
  ];

  notes.forEach(({ freq, delay, dur }) => {
    const start = t + delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  });
}

/**
 * Synthesizes a soft, muted low double-thud for illegal/wrong Retry moves.
 */
function synthIllegal(ctx: AudioContext): void {
  [0, 0.08].forEach((delay) => {
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.06);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.065);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.07);
  });
}

/**
 * Plays a Chess.com-style sound effect using Web Audio synthesis.
 * Non-blocking and safe for rapid scrubbing or SSR environments.
 */
export function playSound(type: SoundType): void {
  if (typeof window === 'undefined' || isMuted()) return;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    switch (type) {
      case 'move':
        synthMoveThock(ctx, 0, 1);
        break;
      case 'capture':
        synthCapture(ctx);
        break;
      case 'castle':
        synthMoveThock(ctx, 0, 1);
        synthMoveThock(ctx, 0.11, 0.78);
        break;
      case 'check':
        synthMoveThock(ctx, 0, 0.9);
        synthCheckPing(ctx);
        break;
      case 'promote':
        synthMoveThock(ctx, 0, 0.85);
        synthPromoteChime(ctx);
        break;
      case 'game-end':
        synthMoveThock(ctx, 0, 0.75);
        synthGameEnd(ctx);
        break;
      case 'illegal':
        synthIllegal(ctx);
        break;
    }
  } catch {
    // Never let audio failures interrupt gameplay or review
  }
}

/**
 * Determines the appropriate Chess.com sound effect for a move in strict priority order.
 */
export function getSoundForMove(
  move: Pick<ParsedMove, 'san'>,
  isFinalMove: boolean
): SoundType {
  if (move.san.endsWith('#') || isFinalMove) {
    return 'game-end';
  }
  if (move.san.includes('+')) {
    return 'check';
  }
  if (move.san.includes('=')) {
    return 'promote';
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    return 'castle';
  }
  if (move.san.includes('x')) {
    return 'capture';
  }
  return 'move';
}
