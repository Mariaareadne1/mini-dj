import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dressed, lightness, nameOf, oneWheel, PARTS, SHAPES, type Design } from '../src/design-page/catalog.ts';
import { fromCode, toCode } from '../src/design-page/link.ts';
import { LOOKS } from '../src/design-page/looks.ts';

const remix: Design = { shape: 'round', look: 'white', changed: { case: ['#d92a75', 'chrome'], keys: ['#f5f6f7', 'lit'] } };

describe('design links', () => {
  it('bring back every shape and look', () => {
    for (const s of SHAPES) for (const l of LOOKS) expect(fromCode(toCode({ shape: s.id, look: l.id, changed: {} }))).toEqual({ shape: s.id, look: l.id, changed: {} });
  });

  it('bring back changed parts', () => {
    expect(toCode(remix)).toBe('round-white~case.d92a75.chrome~keys.f5f6f7.lit');
    expect(fromCode(`#${toCode(remix)}`)).toEqual(remix);
  });

  it('ignore anything that is not a real design', () => {
    for (const code of ['', '#', '#waitlist', 'flip', 'flip-gold', 'square-white']) expect(fromCode(code)).toBeNull();
    expect(fromCode('flip-white~case.zzzzzz.metal~keys.ffffff.wood~hat.ffffff.metal~wheels')).toEqual({ shape: 'flip', look: 'white', changed: {} });
  });
});

describe('designs', () => {
  it('have names people can say', () => {
    expect(nameOf({ ...remix, changed: {} })).toBe('Round in White');
    expect(nameOf(remix)).toBe('Round in White, remixed');
  });

  it('keep the lettering readable on a new case color', () => {
    for (const color of ['#f5f6f7', '#26272a', '#d92a75', '#84d6da']) {
      const look = dressed({ shape: 'flip', look: 'white', changed: { case: [color, 'plastic'] } });
      expect(Math.abs(lightness(look.ink) - lightness(color))).toBeGreaterThan(0.35);
    }
  });

  it('let a changed part win over the look, on both sides', () => {
    const look = dressed({ shape: 'flip', look: 'smoke', changed: { keys: ['#26272a', 'plastic'] } });
    expect(look.keys).toEqual(['#26272a', 'plastic']);
    expect(look.keysB).toBeUndefined();
  });
});

describe('models', () => {
  it('exist for every shape, with everything the page needs', () => {
    for (const { id } of SHAPES) {
      const path = `public/design/${id}.json`;
      expect(existsSync(path), id).toBe(true);
      const model = JSON.parse(readFileSync(path, 'utf8'));
      const names: string[] = model.parts.map((p: { name: string }) => p.name);
      expect(model.id).toBe(id);
      expect(names).toEqual(expect.arrayContaining(['platter_a', 'play_a', 'play_b', 'lcd']));
      expect(names.includes('platter_b')).toBe(!oneWheel(id));
      expect(names.some((n) => n === 'switch' || n === 'song_b')).toBe(oneWheel(id));
    }
  });

  it('offer a real finish for every part', () => {
    for (const p of PARTS) expect(p.materials.length).toBeGreaterThan(3);
  });
});
