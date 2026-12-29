/**
 * The sound of the deck, sample by sample. It has no browser APIs in it, so the
 * same code runs in the audio thread, in the fallback, and in the tests.
 */
import { beatGap, type Beat } from './tempo.ts';

export type Side = 0 | 1;

export type Track = {
  left: Float32Array;
  right: Float32Array;
  rate: number;
  loop: boolean;
};

export type Command =
  | { type: 'load'; side: Side; track: Track }
  | { type: 'play'; side: Side; on: boolean }
  | { type: 'pitch'; side: Side; value: number }
  | { type: 'tone'; side: Side; value: number }
  | { type: 'cue'; side: Side; on: boolean }
  | { type: 'fade'; value: number }
  | { type: 'jump'; side: Side; to: number }
  /** Lines one side's beats up with the other's. Done here, because the page only knows the time roughly. */
  | { type: 'align'; side: Side; beats: [Beat, Beat] }
  | { type: 'hold'; side: Side }
  | { type: 'drag'; side: Side; by: number }
  | { type: 'release'; side: Side }
  | { type: 'nudge'; side: Side; value: number };

export type Report = {
  /** Playhead of each deck, in seconds of its own track. */
  time: [number, number];
  /** Current speed of each deck, where 1 is normal. */
  speed: [number, number];
  playing: [boolean, boolean];
  level: [number, number];
};

const MOTOR_START = 0.09;
const MOTOR_STOP = 0.22;
/** How much a song falls behind while it gets up to normal speed from still, in seconds. */
const START_LAG = MOTOR_START * 0.4;
const HAND = 0.014;
const GLIDE = 0.012;

class Filter {
  private a1 = 0;
  private a2 = 0;
  low = 0;
  high = 0;

  /** One step of a state variable filter. Leaves the results in low and high. */
  step(x: number, g: number, k: number) {
    const d = 1 / (1 + g * (g + k));
    const v3 = x - this.a2;
    const v1 = d * (this.a1 + g * v3);
    const v2 = this.a2 + g * v1;
    this.a1 = 2 * v1 - this.a1;
    this.a2 = 2 * v2 - this.a2;
    this.low = v2;
    this.high = x - k * v1 - v2;
  }

  reset() {
    this.a1 = this.a2 = 0;
  }
}

class Deck {
  track: Track | null = null;
  pos = 0;
  speed = 0;
  playing = false;
  pitch = 0;
  nudge = 0;
  held = false;
  /** Frames the hand has moved that the playhead has not caught up with yet. */
  owed = 0;
  tone = 0;
  toneNow = 0;
  cue = false;
  level = 0;
  gain = 0;
  outL = 0;
  outR = 0;
  /** Fades the last sample out after a jump, so jumping never clicks. */
  private tailL = 0;
  private tailR = 0;
  private fl = new Filter();
  private fr = new Filter();

  load(track: Track) {
    this.track = track;
    this.pos = 0;
    this.speed = 0;
    this.owed = 0;
    this.playing = false;
    this.held = false;
    this.nudge = 0;
    this.fl.reset();
    this.fr.reset();
  }

  jump(seconds: number) {
    if (!this.track) return;
    this.tailL += this.outL;
    this.tailR += this.outR;
    this.pos = this.wrap(seconds * this.track.rate);
    this.owed = 0;
  }

  get seconds() {
    return this.track ? this.pos / this.track.rate : 0;
  }

  /** Where the song would be if it were already at full speed and kept its beat from here. */
  get due() {
    return this.seconds - (1 + this.pitch - this.speed) * START_LAG;
  }

  private wrap(p: number) {
    const n = this.track!.left.length;
    if (this.track!.loop) return ((p % n) + n) % n;
    return Math.max(0, Math.min(n - 1, p));
  }

  private read(data: Float32Array, p: number) {
    const n = data.length;
    const i = Math.floor(p);
    const t = p - i;
    const loop = this.track!.loop;
    const at = (j: number) => (loop ? data[(j + n) % n] : j < 0 || j >= n ? 0 : data[j]);
    const a = at(i - 1);
    const b = at(i);
    const c = at(i + 1);
    const d = at(i + 2);
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  }

  step(rate: number) {
    const t = this.track;
    if (!t) return;
    const ratio = t.rate / rate;
    if (this.held) {
      const move = this.owed / (HAND * rate);
      this.owed -= move;
      // The hand sets the speed. A light smoothing hides the gaps between pointer events.
      this.speed += (move / ratio - this.speed) / (0.004 * rate);
    } else {
      const goal = this.playing ? 1 + this.pitch + this.nudge : 0;
      const time = goal === 0 ? MOTOR_STOP : MOTOR_START;
      this.speed += (goal - this.speed) / (time * rate * 0.4);
      if (goal === 0 && Math.abs(this.speed) < 0.0005) this.speed = 0;
    }
    const next = this.pos + this.speed * ratio;
    this.pos = this.wrap(next);
    if (!t.loop && next >= t.left.length - 1 && this.playing) this.playing = false;

    // A still record is silent, and a slow one is quieter.
    const s = Math.min(1, Math.abs(this.speed) * 5);
    let l = this.read(t.left, this.pos) * s;
    let r = this.read(t.right, this.pos) * s;

    this.toneNow += (this.tone - this.toneNow) / (GLIDE * rate);
    const tone = this.toneNow;
    const amount = Math.max(0, (Math.abs(tone) - 0.04) / 0.96);
    const cutoff = tone < 0 ? 18000 * Math.pow(140 / 18000, amount) : 20 * Math.pow(5200 / 20, amount);
    const g = Math.tan(Math.PI * Math.min(0.45, cutoff / rate));
    this.fl.step(l, g, 0.95);
    this.fr.step(r, g, 0.95);
    if (amount > 0) {
      const mix = Math.min(1, amount * 12);
      l += ((tone < 0 ? this.fl.low : this.fl.high) - l) * mix;
      r += ((tone < 0 ? this.fr.low : this.fr.high) - r) * mix;
    }
    this.tailL *= 0.985;
    this.tailR *= 0.985;
    this.outL = l + this.tailL;
    this.outR = r + this.tailR;
    this.level = Math.max(Math.abs(l), Math.abs(r), this.level * 0.9997);
  }
}

/** Equal power, so the middle of the crossfader is as loud as the ends. */
export function fadeGains(fade: number): [number, number] {
  const x = ((Math.max(-1, Math.min(1, fade)) + 1) * Math.PI) / 4;
  return [Math.cos(x), Math.sin(x)];
}

const soften = (x: number) => (Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.3 * Math.tanh((Math.abs(x) - 0.7) / 0.3)));

export class Mixer {
  private decks = [new Deck(), new Deck()] as const;
  private fade = 0;

  constructor(private rate: number) {}

  send(c: Command) {
    if (c.type === 'fade') {
      this.fade = c.value;
      return;
    }
    const d = this.decks[c.side];
    switch (c.type) {
      case 'load':
        d.load(c.track);
        break;
      case 'play':
        d.playing = c.on;
        break;
      case 'pitch':
        d.pitch = c.value;
        break;
      case 'tone':
        d.tone = c.value;
        break;
      case 'cue':
        d.cue = c.on;
        break;
      case 'jump':
        d.jump(c.to);
        break;
      case 'align':
        this.align(c.side, c.beats);
        break;
      case 'hold':
        d.held = true;
        d.owed = 0;
        break;
      case 'drag':
        if (d.held && d.track) d.owed += c.by * d.track.rate;
        break;
      case 'release':
        d.held = false;
        d.owed = 0;
        break;
      case 'nudge':
        d.nudge = c.value;
        break;
    }
  }

  private align(side: Side, beats: [Beat, Beat]) {
    const [a, b] = this.decks;
    const gap = beatGap(a.due, beats[0], b.due, beats[1]);
    const d = this.decks[side];
    const beat = 60 / beats[side].bpm;
    const by = (side === 0 ? gap : -gap) * beat;
    // There is nothing before the start of a song, so go on to the next beat instead.
    d.jump(d.seconds + by < 0 ? d.seconds + by + beat : d.seconds + by);
  }

  process(left: Float32Array, right: Float32Array) {
    const [a, b] = this.decks;
    const listening = a.cue || b.cue;
    const [fa, fb] = fadeGains(this.fade);
    // Cue is like putting headphones on: you hear that deck, wherever the crossfader is.
    const ga = listening ? (a.cue ? 0.8 : 0) : fa;
    const gb = listening ? (b.cue ? 0.8 : 0) : fb;
    const k = 1 / (GLIDE * this.rate);
    for (let i = 0; i < left.length; i++) {
      a.step(this.rate);
      b.step(this.rate);
      a.gain += (ga - a.gain) * k;
      b.gain += (gb - b.gain) * k;
      left[i] = soften(a.outL * a.gain + b.outL * b.gain);
      right[i] = soften(a.outR * a.gain + b.outR * b.gain);
    }
  }

  report(): Report {
    const [a, b] = this.decks;
    return {
      time: [a.seconds, b.seconds],
      speed: [a.speed, b.speed],
      playing: [a.playing, b.playing],
      level: [a.level, b.level],
    };
  }
}
