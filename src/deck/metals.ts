export type Metal = { id: string; name: string; metal: string; ink: string; a: string; b: string; ground: string; dark?: boolean };

export const METALS: Metal[] = [
  { id: 'silver', name: 'Silver', metal: '#c2c4c6', ink: '#26282b', a: '#6cbdf0', b: '#1f2123', ground: '#d9dadb' },
  { id: 'graphite', name: 'Graphite', metal: '#5a5d61', ink: '#eceef0', a: '#6cbdf0', b: '#e9ebed', ground: '#aeb1b5' },
  { id: 'moss', name: 'Moss', metal: '#8a9a70', ink: '#1f261a', a: '#6cbdf0', b: '#1f2123', ground: '#cfd5c2' },
  { id: 'clay', name: 'Clay', metal: '#cf8d6c', ink: '#33190f', a: '#6cbdf0', b: '#1f2123', ground: '#e6d0c3' },
  { id: 'lilac', name: 'Lilac', metal: '#aaa2cf', ink: '#241f3a', a: '#6cbdf0', b: '#1f2123', ground: '#d6d2e6' },
];
