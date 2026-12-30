import { LOOKS } from './looks.ts';

export type Material = 'metal' | 'turned' | 'chrome' | 'plastic' | 'gloss' | 'rubber' | 'clear' | 'milk' | 'frost' | 'lit';
export type Finish = [color: string, material: Material];

/** What shows through a clear case. `shiny` lists the parts made of metal. */
export type Inside = Record<'pcb' | 'chip' | 'partA' | 'partB' | 'gold' | 'solder' | 'battery' | 'batband', string> & { shiny: string[] };

export type Look = {
  id: string;
  name: string;
  oneColor?: boolean;
  /** The table the deck sits on, which is also the page's background. */
  ground: string;
  /** Lettering on the case. */
  ink: string;
  songB: string;
  waves: [string, string];
  case: Finish;
  wheels: Finish;
  keys: Finish;
  controls: Finish;
  keysB?: Finish;
  buttons?: Finish;
  dark?: boolean;
  glow?: boolean;
  dots?: string;
  inside?: Inside;
};

/** Song A's dot. It is the same on every deck, so any mini DJ is easy to recognize. */
export const DOT = '#5fd0ca';

export const SHAPES = [
  { id: 'flip', name: 'Flip', note: 'Opens like a flip phone, and the lid is the screen.' },
  { id: 'round', name: 'Round', note: 'Turn the outer ring to blend. A and B choose the song on the wheel.' },
  { id: 'original', name: 'Original', note: 'A real disc for each song.' },
  { id: 'wheel', name: 'One wheel', note: 'One big wheel. Slide the switch to change songs.' },
  { id: 'thumbs', name: 'Two thumbs', note: 'Held like a game console, with a wheel under each thumb.' },
  { id: 'big', name: 'Big screen', note: 'The screen runs the full width.' },
  { id: 'pebble', name: 'Pebble', note: 'Rounded all the way around.' },
] as const;
export type ShapeId = (typeof SHAPES)[number]['id'];

/** These have a single wheel that the two songs share. */
export const oneWheel = (shape: ShapeId) => shape === 'wheel' || shape === 'round';

export const PARTS = [
  { id: 'case', name: 'Case', materials: ['metal', 'chrome', 'plastic', 'gloss', 'milk', 'clear'] },
  { id: 'wheels', name: 'Wheels', materials: ['turned', 'chrome', 'plastic', 'gloss', 'frost', 'clear'] },
  { id: 'keys', name: 'Keys', materials: ['metal', 'chrome', 'plastic', 'gloss', 'frost', 'lit'] },
  { id: 'controls', name: 'Knobs', materials: ['metal', 'chrome', 'plastic', 'gloss', 'frost', 'lit'] },
] as const satisfies readonly { id: string; name: string; materials: readonly Material[] }[];
export type PartId = (typeof PARTS)[number]['id'];

export const MATERIALS: Record<Material, string> = {
  metal: 'Metal',
  turned: 'Metal',
  chrome: 'Chrome',
  plastic: 'Matte',
  gloss: 'Glossy',
  rubber: 'Rubber',
  milk: 'Milky',
  frost: 'Frosted',
  clear: 'See-through',
  lit: 'Lit up',
};

export const COLORS: [hex: string, name: string][] = [
  ['#f5f6f7', 'White'],
  ['#e9e4dc', 'Pearl'],
  ['#c2c4c6', 'Silver'],
  ['#26272a', 'Black'],
  ['#d92a75', 'Hot pink'],
  ['#f8c4cf', 'Light pink'],
  ['#9f405d', 'Magenta'],
  ['#5c1826', 'Burgundy'],
  ['#b01523', 'Red'],
  ['#5a4036', 'Cocoa'],
  ['#bfe8d8', 'Mint'],
  ['#84d6da', 'Lagoon'],
  ['#1a5963', 'Turquoise'],
  ['#1f2c4d', 'Midnight'],
];

export type Design = { shape: ShapeId; look: string; changed: Partial<Record<PartId, Finish>> };

export const lookOf = (d: Design) => LOOKS.find((l) => l.id === d.look) ?? LOOKS[0];
export const shapeOf = (d: Design) => SHAPES.find((s) => s.id === d.shape) ?? SHAPES[0];

/** "Flip in Hot pink", or "Flip in Hot pink, remixed" once a part has been changed. */
export function nameOf(d: Design) {
  const name = `${shapeOf(d).name} in ${lookOf(d).name}`;
  return Object.keys(d.changed).length ? `${name}, remixed` : name;
}

/** How light a color looks, from 0 to 1. */
export function lightness(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** The look with someone's changes on top. */
export function dressed(d: Design): Look {
  const base = lookOf(d);
  const look: Look = { ...base, ...d.changed };
  if (d.changed.keys) delete look.keysB;
  if (d.changed.controls) delete look.buttons;
  // Lettering has to stay readable on a new case color.
  if (d.changed.case) look.ink = lightness(d.changed.case[0]) > 0.55 ? '#3a3d42' : '#eef1f5';
  return look;
}
