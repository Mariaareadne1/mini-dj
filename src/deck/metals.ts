/** One color for each group of parts, so a deck can be a single metal or built from blocks. */
export type Metal = {
  id: string;
  name: string;
  body: string;
  platter: string;
  /** The keys take turns between these two. */
  key: string;
  key2: string;
  /** Knobs, faders and cue buttons. */
  knob: string;
  /** Lettering on the body, and the lines on everything that moves. */
  ink: string;
  inkPart: string;
  /** The two songs. */
  a: string;
  b: string;
  /** 1 is bare metal. Lower looks more like enamel over it. */
  shine: number;
  ground: string;
};

export const METALS: Metal[] = [
  {
    id: 'silver',
    name: 'Silver',
    body: '#c2c4c6',
    platter: '#c2c4c6',
    key: '#c2c4c6',
    key2: '#c2c4c6',
    knob: '#c2c4c6',
    ink: '#26282b',
    inkPart: '#26282b',
    a: '#6cbdf0',
    b: '#1f2123',
    shine: 1,
    ground: '#d9dadb',
  },
  {
    id: 'mono',
    name: 'Black and white',
    body: '#1a1b1d',
    platter: '#f1efe9',
    key: '#f1efe9',
    key2: '#1a1b1d',
    knob: '#f1efe9',
    ink: '#f1efe9',
    inkPart: '#1a1b1d',
    a: '#6cbdf0',
    b: '#1a1b1d',
    shine: 0.3,
    ground: '#cfcdc8',
  },
  {
    id: 'raspberry',
    name: 'Raspberry',
    body: '#a93f60',
    platter: '#eba0b5',
    key: '#f6cbd5',
    key2: '#a93f60',
    knob: '#f0a6bb',
    ink: '#ffeaf0',
    inkPart: '#4a1226',
    a: '#6cbdf0',
    b: '#4a1226',
    shine: 0.65,
    ground: '#efcdd6',
  },
  {
    id: 'chartreuse',
    name: 'Chartreuse',
    body: '#9da550',
    platter: '#ebe4d2',
    key: '#ebe4d2',
    key2: '#66732a',
    knob: '#66732a',
    ink: '#2b3010',
    inkPart: '#2b3010',
    a: '#6cbdf0',
    b: '#2b3010',
    shine: 0.65,
    ground: '#dfe0c0',
  },
  {
    id: 'turquoise',
    name: 'Turquoise',
    body: '#1f6a75',
    platter: '#68a7a6',
    key: '#ebe4d2',
    key2: '#1f6a75',
    knob: '#ebe4d2',
    ink: '#eaf4f2',
    inkPart: '#0f3238',
    a: '#6cbdf0',
    b: '#0f3238',
    shine: 0.65,
    ground: '#bdd6d3',
  },
];
