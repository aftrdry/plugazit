// Background music for meme reels, made here from code: a short lo-fi/house loop (kick, clap, hats,
// bass, chords). Nothing is sampled or downloaded, so the audio is PlugAzit's own and cannot match
// anyone's Content ID. The day picks the tempo and chord progression, so posts do not all sound alike.
//
//   writeBeatWav(file, { seconds, seed, hits: [t, ...] })   hits = times of an extra impact (price reveal)
import fs from 'fs';

const RATE = 44100;
// semitone offsets from A (minor keys feel right for "late-night producer" reels)
const PROGRESSIONS = [
  [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], // Am F C G
  [[0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 9], [3, 7, 10, 14]], // Am7 Dm7 G C
  [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -1, 2]], // Am G F E
  [[0, 3, 7, 10], [-4, 0, 3, 7], [-7, -3, 0, 3], [-2, 2, 5, 9]] // Am7 Fmaj7 Dm7 G7
];

function rng(seed) {
  let x = (seed >>> 0) || 1;
  return () => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) / 4294967296); };
}

const hz = semi => 220 * Math.pow(2, semi / 12);

export function makeBeat({ seconds = 10, seed = 1, hits = [] } = {}) {
  const rand = rng(seed * 2654435761);
  const bpm = [96, 100, 104, 110, 118, 122][seed % 6];
  const prog = PROGRESSIONS[seed % PROGRESSIONS.length];
  const beat = 60 / bpm;
  const n = Math.ceil(seconds * RATE);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const add = (i, l, r = l) => { if (i >= 0 && i < n) { L[i] += l; R[i] += r; } };
  const four = bpm >= 110; // house feel: kick on every beat; below that a lo-fi pattern

  const kick = (t0, gain = 0.9) => {
    const s0 = Math.floor(t0 * RATE);
    for (let i = 0; i < RATE * 0.35; i++) {
      const t = i / RATE;
      const f = 45 + 110 * Math.exp(-t * 28);
      add(s0 + i, Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 9) * gain);
    }
  };
  const noise = (t0, len, decay, gain, pan = 0) => {
    const s0 = Math.floor(t0 * RATE);
    let lp = 0;
    for (let i = 0; i < RATE * len; i++) {
      const t = i / RATE;
      const w = rand() * 2 - 1;
      lp += 0.35 * (w - lp);
      const v = (w - lp) * Math.exp(-t * decay) * gain; // high-passed noise
      add(s0 + i, v * (1 - pan), v * (1 + pan));
    }
  };
  const tone = (t0, len, f, gain, { saw = false, attack = 0.01, pan = 0 } = {}) => {
    const s0 = Math.floor(t0 * RATE);
    let lp = 0;
    for (let i = 0; i < RATE * len; i++) {
      const t = i / RATE;
      const ph = (f * t) % 1;
      const raw = saw ? (2 * ph - 1) * 0.6 + Math.sin(2 * Math.PI * f * 1.005 * t) * 0.4 : Math.sin(2 * Math.PI * f * t);
      lp += 0.08 * (raw - lp);
      const env = Math.min(1, t / attack) * Math.min(1, (len - t) / 0.08);
      const v = (saw ? lp : raw) * env * gain;
      add(s0 + i, v * (1 - pan), v * (1 + pan));
    }
  };

  const bars = Math.ceil(seconds / (beat * 4));
  for (let bar = 0; bar < bars; bar++) {
    const t0 = bar * beat * 4;
    const chord = prog[bar % prog.length];
    // chords: soft detuned saws, spread left/right
    chord.forEach((semi, k) => tone(t0, beat * 4, hz(semi), 0.055, { saw: true, attack: 0.25, pan: k % 2 ? 0.4 : -0.4 }));
    for (let b = 0; b < 4; b++) {
      const tb = t0 + b * beat;
      if (four || b === 0 || (b === 2 && bar % 2 === 0)) kick(tb);
      if (!four && b === 2 && bar % 2 === 1) kick(tb + beat * 0.5, 0.7);
      if (b === 1 || b === 3) noise(tb, 0.18, 22, 0.32);
      for (let h = 0; h < 2; h++) noise(tb + h * beat / 2 + (h ? beat * 0.04 : 0), 0.05, 90, h ? 0.09 : 0.06, h ? 0.3 : -0.3);
      // bass: chord root an octave down, on the beat and the off-beat
      tone(tb, beat * 0.45, hz(chord[0] - 24), 0.28);
      if (b % 2) tone(tb + beat / 2, beat * 0.35, hz(chord[0] - 12), 0.14);
    }
  }
  // impact at the price reveal: sub drop + a noise hit
  for (const t of hits) { kick(t, 1.1); noise(t, 0.5, 6, 0.18); }
  // fade in/out, soft limit
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = Math.min(1, t / 0.15) * Math.min(1, (seconds - t) / 0.6);
    L[i] = Math.tanh(L[i] * 1.2) * 0.85 * f;
    R[i] = Math.tanh(R[i] * 1.2) * 0.85 * f;
  }
  return { L, R, bpm, rate: RATE };
}

export function wavBuffer({ L, R, rate }) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  return buf;
}

export function writeBeatWav(file, opts) {
  const beat = makeBeat(opts);
  fs.writeFileSync(file, wavBuffer(beat));
  return beat.bpm;
}
