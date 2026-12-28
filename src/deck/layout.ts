import type { Side } from '../audio/mixer.ts';

/** Where everything sits on the deck, in millimetres from its middle. */
export const PLATTER = { x: 43, y: 11, r: 25, grip: 19.5 };
export const KNOB = { x: 8.5, y: 8.5, turn: (140 * Math.PI) / 180 };
export const CUE = { x: 8.5, y: -7 };
export const PITCH = { x: 74, y: 8, travel: 14 };
export const BLEND = { y: -29, travel: 10 };
export const KEYS = { y: -29, play: 71.1, points: [59.3, 47.5, 35.7, 23.9] };
/** The height of the surface your finger lands on. */
export const TOUCH_Z = 14;

export type Control =
  | { kind: 'platter' | 'knob' | 'cue' | 'pitch' | 'play'; side: Side }
  | { kind: 'point'; side: Side; index: number }
  | { kind: 'blend' };

/** The x of a point key. Points count from left to right on both sides. */
export function pointX(side: Side, index: number) {
  return side === 0 ? -KEYS.points[index] : KEYS.points[3 - index];
}

export function centerOf(c: Control): [number, number] {
  if (c.kind === 'blend') return [0, BLEND.y];
  const s = c.side === 0 ? -1 : 1;
  switch (c.kind) {
    case 'platter':
      return [s * PLATTER.x, PLATTER.y];
    case 'knob':
      return [s * KNOB.x, KNOB.y];
    case 'cue':
      return [s * CUE.x, CUE.y];
    case 'pitch':
      return [s * PITCH.x, PITCH.y];
    case 'play':
      return [s * KEYS.play, KEYS.y];
    case 'point':
      return [pointX(c.side, c.index), KEYS.y];
  }
}

/** Which control is under a finger. The small ones reach a little past their edges. */
export function controlAt(x: number, y: number): Control | null {
  const side: Side = x < 0 ? 0 : 1;
  const ax = Math.abs(x);
  if (Math.hypot(ax - PLATTER.x, y - PLATTER.y) <= PLATTER.r) return { kind: 'platter', side };
  if (Math.hypot(ax - KNOB.x, y - KNOB.y) <= 7.6) return { kind: 'knob', side };
  if (Math.hypot(ax - CUE.x, y - CUE.y) <= 6.5) return { kind: 'cue', side };
  if (ax >= 68 && ax <= 82 && Math.abs(y - PITCH.y) <= 20) return { kind: 'pitch', side };
  if (y <= -19 && y >= -41) {
    if (ax < 17.5) return { kind: 'blend' };
    if (ax > 65.2 && ax < 81) return { kind: 'play', side };
    const i = KEYS.points.findIndex((k) => Math.abs(k - ax) <= 5.9);
    if (i >= 0) return { kind: 'point', side, index: side === 0 ? i : 3 - i };
  }
  return null;
}
