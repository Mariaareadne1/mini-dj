import { describe, expect, it } from 'vitest';
import { centerOf, controlAt, type Control } from '../src/deck/layout.ts';
import { beatGap, landing, spreadPoints } from '../src/deck/state.ts';

describe('layout', () => {
  const all: Control[] = [{ kind: 'blend' }];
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
