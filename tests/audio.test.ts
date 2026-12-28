import { describe, expect, it } from 'vitest';
import { LOOP_A_BPM, LOOP_B_BPM, LOOP_RATE, makeLoopA, makeLoopB } from '../src/audio/loops.ts';
import { fadeGains, Mixer, type Track } from '../src/audio/mixer.ts';
import { findBeat } from '../src/audio/tempo.ts';

const RATE = 48000;
const sine = (hz: number, seconds = 4, rate = 44100): Track => {
  const left = Float32Array.from({ length: seconds * rate }, (_, i) => 0.5 * Math.sin((2 * Math.PI * hz * i) / rate));
  return { left, right: left, rate, loop: true };
};
const run = (m: Mixer, seconds: number) => {
  const l = new Float32Array(Math.round(seconds * RATE));
  const r = new Float32Array(l.length);
  for (let i = 0; i < l.length; i += 128) m.process(l.subarray(i, i + 128), r.subarray(i, i + 128));
  return l;
};
const loud = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
const jumpiest = (x: Float32Array) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1])) : 0), 0);

describe('mixer', () => {
  it('is silent until a deck plays', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: sine(220) });
    expect(loud(run(m, 0.2))).toBe(0);
  });

  it('plays at the speed the pitch fader asks for', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: sine(220) });
    m.send({ type: 'pitch', side: 0, value: 0.05 });
    m.send({ type: 'play', side: 0, on: true });
    run(m, 1);
    const from = m.report().time[0];
    run(m, 1);
    expect(m.report().time[0] - from).toBeCloseTo(1.05, 3);
  });

  it('follows the hand in both directions', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: sine(220) });
    m.send({ type: 'jump', side: 0, to: 2 });
    m.send({ type: 'hold', side: 0 });
    for (const by of [0.3, -0.5]) {
      const from = m.report().time[0];
      m.send({ type: 'drag', side: 0, by });
      run(m, 0.3);
      expect(m.report().time[0] - from).toBeCloseTo(by, 2);
    }
  });

  it('stops under the hand and picks up again on release', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: sine(220) });
    m.send({ type: 'play', side: 0, on: true });
    run(m, 0.5);
    m.send({ type: 'hold', side: 0 });
    run(m, 0.2);
    expect(Math.abs(m.report().speed[0])).toBeLessThan(0.01);
    m.send({ type: 'release', side: 0 });
    run(m, 0.4);
    expect(m.report().speed[0]).toBeCloseTo(1, 2);
  });

  it('keeps the middle of the crossfader as loud as the ends', () => {
    for (const f of [-1, -0.4, 0, 0.7, 1]) {
      const [a, b] = fadeGains(f);
      expect(a * a + b * b).toBeCloseTo(1, 6);
    }
    expect(fadeGains(-1)[1]).toBeCloseTo(0, 6);
  });

  it('lets cue override the crossfader', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 1, track: sine(220) });
    m.send({ type: 'play', side: 1, on: true });
    m.send({ type: 'fade', value: -1 });
    run(m, 0.5);
    expect(loud(run(m, 0.2))).toBeLessThan(0.001);
    m.send({ type: 'cue', side: 1, on: true });
    run(m, 0.2);
    expect(loud(run(m, 0.2))).toBeGreaterThan(0.2);
  });

  it('cuts highs to the left and lows to the right', () => {
    const level = (hz: number, tone: number) => {
      const m = new Mixer(RATE);
      m.send({ type: 'load', side: 0, track: sine(hz) });
      m.send({ type: 'fade', value: -1 });
      m.send({ type: 'tone', side: 0, value: tone });
      m.send({ type: 'play', side: 0, on: true });
      run(m, 0.6);
      return loud(run(m, 0.2));
    };
    const open = level(80, 0);
    expect(level(5000, -1)).toBeLessThan(open * 0.05);
    expect(level(80, -0.5)).toBeGreaterThan(open * 0.8);
    expect(level(80, 1)).toBeLessThan(open * 0.05);
    expect(level(9000, 0.5)).toBeGreaterThan(open * 0.8);
  });

  it('jumps without a click', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: sine(110) });
    m.send({ type: 'fade', value: -1 });
    m.send({ type: 'play', side: 0, on: true });
    const steady = jumpiest(run(m, 1).slice(24000));
    m.send({ type: 'jump', side: 0, to: 1.00227 });
    expect(jumpiest(run(m, 0.1))).toBeLessThan(steady * 3);
  });

  it('stops at the end of a song that does not loop', () => {
    const m = new Mixer(RATE);
    m.send({ type: 'load', side: 0, track: { ...sine(220, 1), loop: false } });
    m.send({ type: 'play', side: 0, on: true });
    run(m, 2);
    expect(m.report().playing[0]).toBe(false);
  });
});

describe('loops', () => {
  const loops = [makeLoopA(), makeLoopB()];

  it('are 16 bars long, never clip and join up at the ends', () => {
    for (const l of loops) {
      expect(l.left.length / LOOP_RATE).toBeCloseTo((16 * 4 * 60) / l.bpm, 3);
      expect(l.left.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(0.75);
      expect(Math.abs(l.left[0] - l.left[l.left.length - 1])).toBeLessThan(0.05);
    }
  });

  it('can be matched within the range of the pitch faders', () => {
    expect(LOOP_B_BPM / LOOP_A_BPM - 1).toBeLessThan(0.08);
  });

  it('have a tempo and first beat that the detector finds', () => {
    for (const l of loops) {
      const b = findBeat(l.left, LOOP_RATE)!;
      expect(b.bpm).toBeCloseTo(l.bpm, 1);
      const beat = 60 / l.bpm;
      expect(Math.min(b.offset, beat - b.offset)).toBeLessThan(0.02);
    }
  });

  it('finds a beat that starts late', () => {
    const l = loops[0];
    const late = new Float32Array(l.left.length + 9000);
    late.set(l.left, 9000);
    const b = findBeat(late, LOOP_RATE)!;
    expect(Math.abs(b.offset - 9000 / LOOP_RATE)).toBeLessThan(0.02);
  });

  it('gives up on silence', () => {
    expect(findBeat(new Float32Array(LOOP_RATE * 10), LOOP_RATE)).toBeNull();
  });
});
