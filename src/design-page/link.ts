import { LOOKS } from './looks.ts';
import { PARTS, SHAPES, type Design, type Material, type PartId } from './catalog.ts';

/**
 * A design fits in the end of a link: `flip-hotpink`, then any changed parts,
 * like `flip-hotpink~keys.f5f6f7.lit`. Anything that isn't a real design is ignored.
 */
export function toCode(d: Design) {
  const parts = PARTS.filter((p) => d.changed[p.id]).map((p) => {
    const [color, material] = d.changed[p.id]!;
    return `~${p.id}.${color.slice(1)}.${material}`;
  });
  return `${d.shape}-${d.look}${parts.join('')}`;
}

export function fromCode(code: string): Design | null {
  const [start, ...rest] = code.replace(/^#/, '').split('~');
  const [shape, look] = start.split('-');
  const known = SHAPES.find((s) => s.id === shape);
  if (!known || !LOOKS.some((l) => l.id === look)) return null;
  const changed: Design['changed'] = {};
  for (const piece of rest) {
    const [id, color, material] = piece.split('.');
    const part = PARTS.find((p) => p.id === id);
    if (!part || !/^[0-9a-f]{6}$/i.test(color ?? '') || !(part.materials as readonly string[]).includes(material)) continue;
    changed[id as PartId] = [`#${color.toLowerCase()}`, material as Material];
  }
  return { shape: known.id, look, changed };
}
