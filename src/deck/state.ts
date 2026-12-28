import type { Engine } from '../audio/engine.ts';
import type { Side } from '../audio/mixer.ts';
import type { Beat } from '../audio/tempo.ts';

/** How far the pitch faders reach, as a share of normal speed. */
export const PITCH_RANGE = 0.08;
/** One turn of a record at 33⅓ rpm. */
export const TURN_SECONDS = 1.8;

export type Song = {
  name: string;
  seconds: number;
  loop: boolean;
  beat: Beat | null;
  peaks: Float32Array;
};

export type SideState = {
  song: Song | null;
  playing: boolean;
  held: boolean;
  /** -1 to 1. */
  pitch: number;
  tone: number;
  cue: boolean;
  /** Saved points, in seconds. */
  points: number[];
};

const side = (): SideState => ({ song: null, playing: false, held: false, pitch: 0, tone: 0, cue: false, points: [0, 0, 0, 0] });
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const wrap = (v: number, n: number) => ((v % n) + n) % n;

/** How far deck B is from deck A, in beats from -0.5 to 0.5. Positive means B is ahead. */
export function beatGap(timeA: number, a: Beat, timeB: number, b: Beat) {
  const phase = (t: number, k: Beat) => ((t - k.offset) * k.bpm) / 60;
  return wrap(phase(timeB, b) - phase(timeA, a) + 0.5, 1) - 0.5;
}

/** Four points spread over a song, each moved to the start of a bar. */
export function spreadPoints(seconds: number, beat: Beat | null) {
  return [0, 1, 2, 3].map((i) => {
    const t = (seconds * i) / 4;
    if (!beat) return t;
    const bar = 240 / beat.bpm;
    return beat.offset + Math.round((t - beat.offset) / bar) * bar;
  }).map((t) => Math.max(0, t));
}

/** Where to land when jumping to a point, so the beat carries straight on. */
export function landing(now: number, point: number, beat: Beat | null) {
  if (!beat) return point;
  const length = 60 / beat.bpm;
  const into = wrap(now - beat.offset, length);
  const pointInto = wrap(point - beat.offset, length);
  let shift = into - pointInto;
  if (shift > length / 2) shift -= length;
  if (shift < -length / 2) shift += length;
  return Math.max(0, point + shift);
}

export type Match = 'no beat' | 'stopped' | 'tempo' | 'gap' | 'in time';

export class DeckState {
  sides: [SideState, SideState] = [side(), side()];
  /** -1 is all A, 1 is all B. */
  fade = 0;
  changed: () => void = () => {};

  constructor(private engine: Engine) {
    engine.send({ type: 'fade', value: this.fade });
  }

  setSong(s: Side, song: Song) {
    const d = this.sides[s];
    d.song = song;
    d.playing = false;
    d.points = spreadPoints(song.seconds, song.beat);
    this.changed();
  }

  play(s: Side, on = !this.sides[s].playing) {
    const d = this.sides[s];
    if (!d.song) return;
    void this.engine.start();
    d.playing = on;
    this.engine.send({ type: 'play', side: s, on });
    this.changed();
  }

  /** The engine stops a song by itself at the end, so listen for that. */
  songEnded(s: Side) {
    if (!this.sides[s].playing) return;
    this.sides[s].playing = false;
    this.changed();
  }

  setPitch(s: Side, v: number) {
    // A tiny notch at zero, so normal speed is easy to find again.
    const x = clamp(v);
    this.sides[s].pitch = Math.abs(x) < 0.012 ? 0 : x;
    this.engine.send({ type: 'pitch', side: s, value: this.sides[s].pitch * PITCH_RANGE });
    this.changed();
  }

  setTone(s: Side, v: number) {
    const x = clamp(v);
    this.sides[s].tone = Math.abs(x) < 0.04 ? 0 : x;
    this.engine.send({ type: 'tone', side: s, value: this.sides[s].tone });
    this.changed();
  }

  setFade(v: number) {
    this.fade = clamp(v);
    this.engine.send({ type: 'fade', value: this.fade });
    this.changed();
  }

  toggleCue(s: Side) {
    void this.engine.start();
    this.sides[s].cue = !this.sides[s].cue;
    this.engine.send({ type: 'cue', side: s, on: this.sides[s].cue });
    this.changed();
  }

  point(s: Side, i: number) {
    const d = this.sides[s];
    if (!d.song) return;
    const to = d.playing ? landing(this.engine.time(s), d.points[i], d.song.beat) : d.points[i];
    this.engine.send({ type: 'jump', side: s, to });
    if (!d.playing) this.play(s, true);
    this.changed();
  }

  savePoint(s: Side, i: number) {
    this.sides[s].points[i] = this.engine.time(s);
    this.changed();
  }

  hold(s: Side) {
    void this.engine.start();
    this.sides[s].held = true;
    this.engine.send({ type: 'hold', side: s });
    this.changed();
  }

  drag(s: Side, seconds: number) {
    this.engine.send({ type: 'drag', side: s, by: seconds });
  }

  release(s: Side) {
    this.sides[s].held = false;
    this.engine.send({ type: 'release', side: s });
    this.changed();
  }

  nudge(s: Side, value: number) {
    this.engine.send({ type: 'nudge', side: s, value });
  }

  bpm(s: Side) {
    const d = this.sides[s];
    return d.song?.beat ? d.song.beat.bpm * (1 + d.pitch * PITCH_RANGE) : null;
  }

  match(): { state: Match; gap: number } {
    const [a, b] = this.sides;
    if (!a.song?.beat || !b.song?.beat) return { state: 'no beat', gap: 0 };
    if (!a.playing || !b.playing) return { state: 'stopped', gap: 0 };
    const gap = beatGap(this.engine.time(0), a.song.beat, this.engine.time(1), b.song.beat);
    if (Math.abs(this.bpm(0)! - this.bpm(1)!) > 0.25) return { state: 'tempo', gap };
    return { state: Math.abs(gap) < 0.06 ? 'in time' : 'gap', gap };
  }
}
