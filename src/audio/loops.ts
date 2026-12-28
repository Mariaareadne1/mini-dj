/**
 * The two loops that come with the deck, written as code instead of recordings.
 *
 * Loop B is faster than loop A, and it is tuned higher by exactly the same amount.
 * On a record deck, speed and pitch move together, so once the two are beatmatched
 * they are also in the same key.
 */
export const LOOP_RATE = 44100;
export const LOOP_A_BPM = 118;
export const LOOP_B_BPM = 124;
const BARS = 16;

export type Loop = { left: Float32Array; right: Float32Array; bpm: number };

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

class Tape {
  left: Float32Array;
  right: Float32Array;
  beat: number;
  private n: number;

  constructor(
    readonly bpm: number,
    private tuning = 1,
  ) {
    this.beat = (60 / bpm) * LOOP_RATE;
    this.n = Math.round(this.beat * 4 * BARS);
    this.left = new Float32Array(this.n);
    this.right = new Float32Array(this.n);
  }

  /** Adds a sound at a beat. Anything past the end wraps to the start, so the loop is seamless. */
  add(beat: number, seconds: number, gain: number, pan: number, voice: (t: number, i: number) => number) {
    const from = Math.round(beat * this.beat);
    const count = Math.floor(seconds * LOOP_RATE);
    const l = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const r = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
    for (let i = 0; i < count; i++) {
      const end = Math.min(1, (count - i) / 200);
      const v = voice(i / LOOP_RATE, i) * end;
      const j = (from + i) % this.n;
      this.left[j] += v * l;
      this.right[j] += v * r;
    }
  }

  kick(beat: number, gain = 0.8) {
    this.add(beat, 0.34, gain, 0, (t) => {
      const phase = 2 * Math.PI * (47 * t + (118 / 34) * (1 - Math.exp(-34 * t)));
      return Math.sin(phase) * Math.exp(-t * 9) * Math.min(1, t * 900) + 0.12 * Math.sin(t * 9000) * Math.exp(-t * 420);
    });
  }

  hat(beat: number, gain: number, decay: number, pan: number, seed: number) {
    const noise = random(seed);
    let a = 0;
    let b = 0;
    this.add(beat, decay * 5, gain, pan, (t) => {
      const x = noise();
      const y = x - a;
      a = x;
      const z = y - b * 0.6;
      b = y;
      return z * 0.5 * Math.exp(-t / decay);
    });
  }

  clap(beat: number, gain: number, seed: number) {
    const noise = random(seed);
    let low = 0;
    let band = 0;
    this.add(beat, 0.3, gain, 0.05, (t) => {
      low += 0.22 * band;
      band += 0.22 * (noise() - low - 0.7 * band);
      const flutter = t < 0.03 ? 0.55 + 0.45 * Math.cos(2 * Math.PI * t * 100) : 1;
      return band * flutter * Math.exp(-Math.max(0, t - 0.02) * 17);
    });
  }

  rim(beat: number, gain: number, pan: number, pitch: number) {
    this.add(beat, 0.12, gain, pan, (t) => {
      const w = 2 * Math.PI * pitch * t;
      return (Math.sin(w) + 0.6 * Math.sin(w * 1.51)) * Math.exp(-t * 55);
    });
  }

  bass(beat: number, beats: number, note: number, gain: number) {
    const f = midi(note) * this.tuning;
    const length = (beats * this.beat) / LOOP_RATE;
    let y = 0;
    this.add(beat, length + 0.05, gain, 0, (t) => {
      const p = (f * t) % 1;
      const saw = 2 * p - 1;
      const open = 0.03 + 0.1 * Math.exp(-t * 11);
      y += open * (saw - y);
      const shape = Math.min(1, t * 250) * (t > length ? Math.max(0, 1 - (t - length) * 25) : 1);
      return (Math.sin(2 * Math.PI * f * t) * 0.75 + y * 0.9) * shape * Math.exp(-t * 1.6);
    });
  }

  /** A warm electric piano chord. */
  chord(beat: number, seconds: number, notes: number[], gain: number, decay: number) {
    notes.forEach((n, i) => {
      const f = midi(n) * this.tuning;
      const pan = notes.length > 1 ? (i / (notes.length - 1)) * 1.1 - 0.55 : 0;
      this.add(beat, seconds, gain, pan, (t) => {
        const w = 2 * Math.PI * f * t;
        const bell = Math.sin(w * 2) * 1.1 * Math.exp(-t * 7);
        return Math.sin(w + bell + 0.15 * Math.sin(2 * Math.PI * 4.6 * t)) * Math.min(1, t * 350) * Math.exp(-t / decay);
      });
    });
  }

  pad(beat: number, beats: number, notes: number[], gain: number) {
    const length = (beats * this.beat) / LOOP_RATE;
    notes.forEach((n, i) => {
      for (const spread of [-1, 1]) {
        const f = midi(n) * this.tuning * (1 + spread * 0.0022);
        this.add(beat, length + 0.7, gain, spread * 0.7, (t) => {
          const w = 2 * Math.PI * f * t + i;
          const s = Math.sin(w) + 0.35 * Math.sin(2 * w) + 0.16 * Math.sin(3 * w);
          return s * Math.min(1, t / 0.6) * Math.min(1, Math.max(0, (length + 0.7 - t) / 0.7));
        });
      }
    });
  }

  pluck(beat: number, note: number, gain: number, pan: number) {
    const f = midi(note) * this.tuning;
    for (const [late, quieter, side] of [
      [0, 1, pan],
      [0.75, 0.34, -pan],
      [1.5, 0.14, pan],
    ]) {
      this.add(beat + late, 0.5, gain * quieter, side, (t) => {
        const w = 2 * Math.PI * f * t;
        return (Math.sin(w + 1.4 * Math.sin(w * 3) * Math.exp(-t * 26)) + 0.2 * Math.sin(2 * w)) * Math.min(1, t * 700) * Math.exp(-t * 9);
      });
    }
  }

  finish(): Loop {
    let peak = 0;
    for (let i = 0; i < this.n; i++) peak = Math.max(peak, Math.abs(this.left[i]), Math.abs(this.right[i]));
    // Gentle saturation, then the same level for both loops.
    const drive = 1.5 / peak;
    const top = Math.tanh(1.5);
    for (let i = 0; i < this.n; i++) {
      this.left[i] = (Math.tanh(this.left[i] * drive) / top) * 0.72;
      this.right[i] = (Math.tanh(this.right[i] * drive) / top) * 0.72;
    }
    return { left: this.left, right: this.right, bpm: this.bpm };
  }
}

// A minor 9, F major 9, D minor 9, E minor 7
const CHORDS = [
  [57, 60, 64, 67, 71],
  [53, 57, 60, 64, 67],
  [50, 57, 60, 64, 65],
  [52, 59, 62, 67, 71],
];
const ROOTS = [33, 29, 38, 28];

/** Loop A: a slow, warm house groove. */
export function makeLoopA(): Loop {
  const t = new Tape(LOOP_A_BPM);
  for (let bar = 0; bar < BARS; bar++) {
    const at = bar * 4;
    const c = CHORDS[Math.floor(bar / 2) % 4];
    const root = ROOTS[Math.floor(bar / 2) % 4];
    const full = bar >= 4;
    const quiet = bar >= 12 && bar < 14;
    for (let b = 0; b < 4; b++) {
      if (!quiet) t.kick(at + b);
      t.hat(at + b + 0.5, 0.17, 0.05, 0.15, bar * 8 + b);
      if (full) for (const s of [0.25, 0.77]) t.hat(at + b + s, 0.06, 0.018, -0.3, bar * 31 + b);
    }
    t.clap(at + 1, 0.42, bar + 3);
    t.clap(at + 3, 0.42, bar + 90);
    t.chord(at + 0.5, 0.9, c.slice(1), 0.085, 0.24);
    t.chord(at + 2.25, 1.1, c.slice(1), 0.07, 0.34);
    if (bar % 2 === 1) t.chord(at + 3.5, 0.7, c.slice(1), 0.06, 0.2);
    for (const [b, len, up] of [
      [0.5, 0.4, 0],
      [1.5, 0.25, 0],
      [1.75, 0.4, 12],
      [2.75, 0.5, 0],
      [3.5, 0.4, 7],
    ])
      t.bass(at + b, len, root + up, 0.36);
    if (full) t.pad(at, 4, c.slice(1, 4), 0.016);
  }
  return t.finish();
}

/** Loop B: brighter and busier, with a melody that sits on top of loop A. */
export function makeLoopB(): Loop {
  const t = new Tape(LOOP_B_BPM, LOOP_B_BPM / LOOP_A_BPM);
  const tune = [76, 0, 72, 0, 71, 0, 67, 69, 0, 72, 0, 76, 0, 74, 71, 0];
  for (let bar = 0; bar < BARS; bar++) {
    const at = bar * 4;
    const c = CHORDS[Math.floor(bar / 2) % 4];
    const root = ROOTS[Math.floor(bar / 2) % 4];
    const breath = bar >= 8 && bar < 10;
    for (let b = 0; b < 4; b++) {
      if (!breath) t.kick(at + b, 0.74);
      for (let s = 0; s < 4; s++) t.hat(at + b + s / 4 + (s % 2 ? 0.02 : 0), s === 2 ? 0.16 : 0.07, s === 2 ? 0.04 : 0.015, s % 2 ? 0.4 : -0.2, bar * 17 + b * 4 + s);
    }
    t.clap(at + 1, 0.3, bar + 11);
    t.clap(at + 3, 0.3, bar + 41);
    for (const [b, p, side] of [
      [0.75, 420, -0.5],
      [1.5, 610, 0.5],
      [2.25, 420, -0.5],
      [3.25, 610, 0.5],
      [3.75, 500, 0.1],
    ])
      t.rim(at + b, 0.13, side, p);
    for (const b of [0, 0.75, 1.5, 2.5, 3.25]) t.bass(at + b, 0.22, root + (b === 2.5 ? 12 : 0), 0.3);
    t.pad(at, 4, c.slice(1), 0.022);
    if (bar >= 2)
      tune.forEach((n, i) => {
        if (n && (bar % 4 !== 3 || i < 9)) t.pluck(at + i / 4, n, 0.12, i % 2 ? 0.35 : -0.35);
      });
  }
  return t.finish();
}
