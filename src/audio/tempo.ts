export type Beat = { bpm: number; offset: number };

/**
 * Finds the tempo of a song and where its first beat falls.
 * It listens for sudden rises in low and high sound, then looks for the spacing
 * that explains most of them. It works well on dance music and guesses on the rest.
 */
export function findBeat(left: Float32Array, rate: number): Beat | null {
  const hop = Math.round(rate / 200);
  const fps = rate / hop;
  // A minute and a half from the middle is plenty, and keeps long songs quick.
  const span = Math.min(left.length, Math.round(rate * 90));
  const from = Math.floor((left.length - span) / 2 / hop) * hop;
  const n = Math.floor(span / hop);
  if (n < fps * 4) return null;
  const rise = new Float32Array(n);
  let low = 0;
  let lastLow = 0;
  let lastAll = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 150) / rate);
  for (let i = 0; i < n; i++) {
    let el = 0;
    let ea = 0;
    for (let j = 0; j < hop; j++) {
      const x = left[from + i * hop + j];
      low += k * (x - low);
      el += low * low;
      ea += x * x;
    }
    const a = Math.log1p(300 * Math.sqrt(el / hop));
    const b = Math.log1p(300 * Math.sqrt(ea / hop));
    rise[i] = i ? Math.max(0, a - lastLow) + 0.4 * Math.max(0, b - lastAll) : 0;
    lastLow = a;
    lastAll = b;
  }
  let mean = 0;
  for (const v of rise) mean += v / n;
  if (mean < 1e-5) return null;
  // Slightly blurred, so a beat that falls between two frames still counts.
  const soft = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = -3; j <= 3; j++) s += (rise[i + j] ?? 0) * (1 - Math.abs(j) / 4);
    soft[i] = s - mean * 4;
  }

  const comb = (bpm: number) => {
    const period = (60 / bpm) * fps;
    let best = -Infinity;
    let at = 0;
    for (let p = 0; p < period; p++) {
      let s = 0;
      let c = 0;
      for (let q = p; q < n; q += period) {
        s += soft[Math.round(q)] ?? 0;
        c++;
      }
      if (s / c > best) {
        best = s / c;
        at = p;
      }
    }
    return { score: best, at };
  };
  const taste = (bpm: number) => Math.exp(-0.5 * Math.pow(Math.log2(bpm / 122) / 0.55, 2));

  let bpm = 120;
  let top = -Infinity;
  // Short windows first: a coarse tempo can't stay in step for a whole song.
  const part = Math.min(n, Math.round(fps * 12));
  for (let b = 72; b < 176; b += 0.5) {
    const period = (60 / b) * fps;
    let s = 0;
    for (const m of [1, 2, 4]) {
      const lag = period * m;
      const l0 = Math.floor(lag);
      const f = lag - l0;
      let c = 0;
      for (let i = 0; i + l0 + 1 < part * 3 && i + l0 + 1 < n; i++) c += soft[i] * (soft[i + l0] * (1 - f) + soft[i + l0 + 1] * f);
      s += c / m;
    }
    s *= taste(b);
    if (s > top) {
      top = s;
      bpm = b;
    }
  }
  let fit = comb(bpm);
  const middle = bpm;
  for (let b = middle - 0.6; b <= middle + 0.6; b += 0.02) {
    const c = comb(b);
    if (c.score > fit.score) {
      fit = c;
      bpm = b;
    }
  }
  // Most produced music sits on a whole number.
  const whole = Math.round(bpm);
  if (Math.abs(whole - bpm) < 0.12) {
    bpm = whole;
    fit = comb(whole);
  }
  const beat = 60 / bpm;
  const start = from / rate + fit.at / fps;
  return { bpm, offset: ((start % beat) + beat) % beat };
}

/** How far deck B is from deck A, in beats from -0.5 to 0.5. Positive means B is ahead. */
export function beatGap(timeA: number, a: Beat, timeB: number, b: Beat) {
  const phase = (t: number, k: Beat) => ((t - k.offset) * k.bpm) / 60;
  return (((phase(timeB, b) - phase(timeA, a) + 0.5) % 1) + 1) % 1 - 0.5;
}
