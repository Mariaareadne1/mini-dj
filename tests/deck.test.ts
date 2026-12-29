import { describe, expect, it } from 'vitest';
import { centerOf, controlAt, type Control } from '../src/deck/layout.ts';
import type { Engine } from '../src/audio/engine.ts';
import { Mixer, type Command } from '../src/audio/mixer.ts';
import { beatGap } from '../src/audio/tempo.ts';
import { DeckState, landing, pitchFor, spreadPoints } from '../src/deck/state.ts';

describe('layout', () => {
  const all: Control[] = [{ kind: 'blend' }, { kind: 'sync' }];
  for (const side of [0, 1] as const) {
    for (const kind of ['platter', 'knob', 'cue', 'pitch', 'play'] as const) all.push({ kind, side });
    for (let index = 0; index < 4; index++) all.push({ kind: 'point', side, index });
  }

  it('finds every control at its own middle', () => {
    for (const c of all) expect(controlAt(...centerOf(c))).toEqual(c);
  });

  it('finds nothing off the deck or on the screen', () => {
    expect(controlAt(0, 25)).toBeNull();
    expect(controlAt(120, 0)).toBeNull();
  });

  it('counts points from left to right on both sides', () => {
    const x = (side: 0 | 1) => [0, 1, 2, 3].map((index) => centerOf({ kind: 'point', side, index })[0]);
    for (const side of [0, 1] as const) expect(x(side)).toEqual([...x(side)].sort((a, b) => a - b));
  });
});

describe('beats', () => {
  const a = { bpm: 120, offset: 0 };

  it('measures how far apart two songs are', () => {
    expect(beatGap(4, a, 4, a)).toBeCloseTo(0);
    expect(beatGap(4, a, 4.1, a)).toBeCloseTo(0.2);
    expect(beatGap(4.1, a, 4, a)).toBeCloseTo(-0.2);
    expect(beatGap(4, a, 7.05, { bpm: 60, offset: 0.05 })).toBeCloseTo(0);
  });

  it('carries the beat across a jump', () => {
    const to = landing(3.2, 16, a);
    expect(beatGap(3.2, a, to, a)).toBeCloseTo(0);
    expect(Math.abs(to - 16)).toBeLessThanOrEqual(0.25);
    expect(landing(3.2, 16, null)).toBe(16);
  });

  it('puts the first points on bars', () => {
    const late = { bpm: 120, offset: 0.3 };
    for (const p of spreadPoints(61, late).slice(1)) expect(((p - 0.3) / 2) % 1).toBeCloseTo(0);
    expect(spreadPoints(40, null)).toEqual([0, 10, 20, 30]);
  });
});

describe('sync', () => {
  const RATE = 8000;

  /** The real mixer, stepped by hand instead of by an audio device. */
  function setUp(bpmA: number, bpmB: number | null) {
    const mixer = new Mixer(RATE);
    const engine = {
      report: mixer.report(),
      start: async () => {},
      send: (c: Command) => mixer.send(c),
      time: (s: 0 | 1) => mixer.report().time[s],
    };
    const deck = new DeckState(engine as unknown as Engine);
    const run = (seconds: number) => {
      mixer.process(new Float32Array(seconds * RATE), new Float32Array(seconds * RATE));
      engine.report = mixer.report();
    };
    [bpmA, bpmB].forEach((bpm, i) => {
      const data = new Float32Array(RATE * 60);
      mixer.send({ type: 'load', side: i as 0 | 1, track: { left: data, right: data, rate: RATE, loop: false } });
      deck.setSong(i as 0 | 1, { name: '', seconds: 60, loop: false, beat: bpm ? { bpm, offset: 0.1 * i } : null, peaks: data });
    });
    return { deck, run };
  }

  it('matches the speed and the beat, and they stay together', () => {
    const { deck, run } = setUp(118, 124);
    deck.play(0);
    run(1.3);
    deck.play(1);
    run(2);
    expect(deck.match().state).toBe('tempo');
    expect(deck.sync()).toBe('synced');
    for (const wait of [0.5, 20]) {
      run(wait);
      expect(deck.bpm(1)).toBeCloseTo(118);
      expect(Math.abs(deck.match().gap)).toBeLessThan(0.01);
    }
  });

  it('moves the side you hear less of, or the one that is stopped', () => {
    const mixed = setUp(118, 124);
    mixed.deck.play(0);
    mixed.deck.play(1);
    mixed.deck.setFade(0.8);
    mixed.deck.sync();
    expect(mixed.deck.sides.map((d) => d.pitch === 0)).toEqual([false, true]);
    const stopped = setUp(118, 124);
    stopped.deck.setFade(0.8);
    stopped.deck.play(0);
    stopped.deck.sync();
    expect(stopped.deck.sides.map((d) => d.pitch === 0)).toEqual([true, false]);
  });

  it('starts a synced side in time, from play or from a point', () => {
    for (const begin of [(d: DeckState) => d.play(1), (d: DeckState) => d.point(1, 2)]) {
      const { deck, run } = setUp(118, 124);
      deck.play(0);
      run(1.7);
      deck.sync();
      run(0.6);
      begin(deck);
      run(1);
      expect(Math.abs(deck.match().gap)).toBeLessThan(0.01);
      expect(deck.synced).toBe(true);
    }
  });

  it('turns off when pressed again or when a hand changes the match', () => {
    const { deck, run } = setUp(118, 124);
    deck.play(0);
    deck.play(1);
    run(1);
    for (const change of [() => deck.sync(), () => deck.setPitch(0, 0.5), () => deck.nudge(1, 0.04), () => deck.hold(0)]) {
      deck.sync();
      expect(deck.synced).toBe(true);
      change();
      expect(deck.synced).toBe(false);
    }
  });

  it('says so when it cannot', () => {
    expect(setUp(90, 140).deck.sync()).toBe('too far');
    expect(setUp(118, null).deck.sync()).toBe('no beat');
    expect(pitchFor(100, 108)).toBeCloseTo(1);
    expect(pitchFor(100, 109)).toBeNull();
  });
});
