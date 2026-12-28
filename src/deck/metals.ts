/** Each deck is one color all over. Only the caps, arrows and lettering differ. */
export type Metal = {
  id: string;
  name: string;
  metal: string;
  ink: string;
  /** The two songs. */
  a: string;
  b: string;
  /** 1 is bare metal. Lower lets more of the dye show. */
  shine: number;
  ground: string;
};

export const METALS: Metal[] = [
  { id: 'silver', name: 'Silver', metal: '#c2c4c6', ink: '#26282b', a: '#6cbdf0', b: '#1f2123', shine: 1, ground: '#d9dadb' },
  { id: 'black', name: 'Black', metal: '#2b2c2f', ink: '#eceef0', a: '#6cbdf0', b: '#6f7277', shine: 0.9, ground: '#c4c5c7' },
  { id: 'raspberry', name: 'Raspberry', metal: '#9f405d', ink: '#fff0f4', a: '#6cbdf0', b: '#3d0f20', shine: 0.9, ground: '#efcdd6' },
  { id: 'chartreuse', name: 'Chartreuse', metal: '#92994a', ink: '#2b3010', a: '#6cbdf0', b: '#262a10', shine: 0.9, ground: '#dfe0c0' },
  { id: 'turquoise', name: 'Turquoise', metal: '#1a5963', ink: '#eaf4f2', a: '#6cbdf0', b: '#0b272c', shine: 0.9, ground: '#bdd6d3' },
];
