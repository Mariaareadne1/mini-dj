// The looks people start from. Colors were tuned in the 3D renders first.
import type { Look } from './catalog.ts';

export const LOOKS: Look[] = [
  {
    id: 'hotpink', name: 'Hot pink', ground: '#3b1626', ink: '#ffe3ee', songB: '#ffe1ee', waves: ['#86e6df', '#ffffff'],
    case: ['#d92a75', 'metal'], wheels: ['#d92a75', 'turned'], keys: ['#ff86b8', 'lit'], controls: ['#d92a75', 'metal'],
    buttons: ['#ff86b8', 'lit'], dark: true, glow: true,
  },
  {
    id: 'white', name: 'White', ground: '#c3c8ce', ink: '#8d949d', songB: '#a4adb8', waves: ['#86e6df', '#ffffff'],
    case: ['#f5f6f7', 'plastic'], wheels: ['#f8f9fa', 'gloss'], keys: ['#f8f9fa', 'gloss'], controls: ['#f8f9fa', 'gloss'],
  },
  {
    id: 'chrome', name: 'Chrome', ground: '#c4c5c9', ink: '#33363b', songB: '#4a4e55', waves: ['#86e6df', '#eef1f3'],
    case: ['#dfe1e4', 'chrome'], wheels: ['#d4d6d9', 'turned'], keys: ['#dfe1e4', 'chrome'], controls: ['#dfe1e4', 'chrome'],
  },
  {
    id: 'snow', name: 'Snow', ground: '#d6dde3', ink: '#7f8a96', songB: '#a4adb8', waves: ['#86e6df', '#ffffff'],
    case: ['#f4fbff', 'milk'], wheels: ['#ffffff', 'frost'], keys: ['#fbfcfd', 'gloss'], controls: ['#fbfcfd', 'gloss'],
    inside: { pcb: '#ffffff', chip: '#aeb9c4', partA: '#dfe6ec', partB: '#a6dcd8', gold: '#cdd6de', solder: '#e4e8ec', battery: '#f4f6f8', batband: '#86d8d2', shiny: ['battery'] },
  },
  {
    id: 'phone', name: 'Clear phone', ground: '#e3e1e4', ink: '#2b2a33', songB: '#f0428c', waves: ['#86e6df', '#ff8dbb'],
    case: ['#f6fbfc', 'clear'], wheels: ['#eef5f8', 'frost'], keys: ['#eef5f8', 'frost'], controls: ['#eef5f8', 'frost'],
    inside: { pcb: '#f4f2ee', chip: '#f0428c', partA: '#ffd93b', partB: '#2fb9b3', gold: '#e84a93', solder: '#d5d8da', battery: '#2fb9b3', batband: '#ffd93b', shiny: [] },
  },
  {
    id: 'smoke', name: 'Smoke', ground: '#343740', ink: '#cfd6de', songB: '#eef4ff', waves: ['#7be8e0', '#ffffff'],
    case: ['#dbe1ea', 'clear'], wheels: ['#6a6f7b', 'turned'], keys: ['#45d3cb', 'lit'], controls: ['#5a5e68', 'metal'],
    keysB: ['#eef4ff', 'lit'], buttons: ['#e8eef5', 'lit'], dark: true, glow: true,
    inside: { pcb: '#30343e', chip: '#0d0e11', partA: '#3a3e48', partB: '#5a606c', gold: '#d9b25a', solder: '#c9ccd2', battery: '#33363e', batband: '#d9b25a', shiny: ['gold', 'battery'] },
  },
  {
    id: 'watermelon', name: 'Watermelon', ground: '#ecd3d3', ink: '#fff1f1', songB: '#c22443', waves: ['#86e6df', '#ffb3c0'],
    case: ['#ff8c9c', 'clear'], wheels: ['#ffc4cd', 'frost'], keys: ['#ffe3e6', 'gloss'], controls: ['#ffe3e6', 'gloss'],
    inside: { pcb: '#ffd9dd', chip: '#a81f3a', partA: '#ff9aa8', partB: '#ffffff', gold: '#e8506a', solder: '#f3e4e6', battery: '#fff3f4', batband: '#e8506a', shiny: ['battery'] },
  },
  {
    id: 'mint', name: 'Mint', ground: '#d9e4de', ink: '#3d6656', songB: '#4f8a74', waves: ['#86e6df', '#c8f2df'],
    case: ['#bfe8d8', 'plastic'], wheels: ['#bfe8d8', 'plastic'], keys: ['#c9f0e1', 'gloss'], controls: ['#c9f0e1', 'gloss'],
  },
  {
    id: 'lagoon', name: 'Lagoon', ground: '#cfe0de', ink: '#0c3d42', songB: '#0f5a63', waves: ['#86e6df', '#c9fff6'],
    case: ['#84d6da', 'clear'], wheels: ['#eef6f5', 'frost'], keys: ['#f3f7f6', 'gloss'], controls: ['#f3f7f6', 'gloss'],
    inside: { pcb: '#c9d3d5', chip: '#5f8f94', partA: '#a9c4c6', partB: '#7fb0b4', gold: '#f1f6f6', solder: '#eef2f2', battery: '#e4eaea', batband: '#4fa3a8', shiny: ['pcb', 'gold', 'battery'] },
  },
  {
    id: 'club', name: 'Club', ground: '#bfc0c2', ink: '#e6e8ea', songB: '#8b8f95', waves: ['#86e6df', '#eef1f3'],
    case: ['#26272a', 'metal'], wheels: ['#2f3034', 'turned'], keys: ['#26272a', 'metal'], controls: ['#26272a', 'metal'],
    dots: '#dfe3e6',
  },
  {
    id: 'silver', name: 'Silver', oneColor: true, ground: '#d3d2d0', ink: '#26282b', songB: '#1f2123', waves: ['#86e6df', '#eef1f3'],
    case: ['#c2c4c6', 'metal'], wheels: ['#c2c4c6', 'turned'], keys: ['#c2c4c6', 'metal'], controls: ['#c2c4c6', 'metal'],
  },
  {
    id: 'black', name: 'Black', oneColor: true, ground: '#c3c1bf', ink: '#eceef0', songB: '#6f7277', waves: ['#86e6df', '#eef1f3'],
    case: ['#2b2c2f', 'metal'], wheels: ['#2b2c2f', 'turned'], keys: ['#2b2c2f', 'metal'], controls: ['#2b2c2f', 'metal'],
  },
  {
    id: 'magenta', name: 'Magenta', oneColor: true, ground: '#eac6cc', ink: '#fff0f4', songB: '#3d0f20', waves: ['#86e6df', '#eef1f3'],
    case: ['#9f405d', 'metal'], wheels: ['#9f405d', 'turned'], keys: ['#9f405d', 'metal'], controls: ['#9f405d', 'metal'],
  },
  {
    id: 'pink', name: 'Light pink', oneColor: true, ground: '#efd3d3', ink: '#5a2a35', songB: '#5b2b37', waves: ['#86e6df', '#eef1f3'],
    case: ['#f8c4cf', 'metal'], wheels: ['#f8c4cf', 'turned'], keys: ['#f8c4cf', 'metal'], controls: ['#f8c4cf', 'metal'],
  },
  {
    id: 'turquoise', name: 'Turquoise', oneColor: true, ground: '#bcd3cf', ink: '#eaf4f2', songB: '#0b272c', waves: ['#86e6df', '#eef1f3'],
    case: ['#1a5963', 'metal'], wheels: ['#1a5963', 'turned'], keys: ['#1a5963', 'metal'], controls: ['#1a5963', 'metal'],
  },
  {
    id: 'midnight', name: 'Midnight', oneColor: true, ground: '#c6cbd6', ink: '#eaf0fa', songB: '#7f8cab', waves: ['#86e6df', '#eef1f3'],
    case: ['#1f2c4d', 'metal'], wheels: ['#1f2c4d', 'turned'], keys: ['#1f2c4d', 'metal'], controls: ['#1f2c4d', 'metal'],
  },
  {
    id: 'burgundy', name: 'Burgundy', oneColor: true, ground: '#dcc8ca', ink: '#fdeef0', songB: '#b98a92', waves: ['#86e6df', '#eef1f3'],
    case: ['#5c1826', 'metal'], wheels: ['#5c1826', 'turned'], keys: ['#5c1826', 'metal'], controls: ['#5c1826', 'metal'],
  },
  {
    id: 'cocoa', name: 'Cocoa', oneColor: true, ground: '#d8cec7', ink: '#f8efe9', songB: '#b59a8c', waves: ['#86e6df', '#eef1f3'],
    case: ['#5a4036', 'metal'], wheels: ['#5a4036', 'turned'], keys: ['#5a4036', 'metal'], controls: ['#5a4036', 'metal'],
  },
  {
    id: 'pearl', name: 'Pearl', oneColor: true, ground: '#cdc9c3', ink: '#4a4640', songB: '#8d877d', waves: ['#86e6df', '#eef1f3'],
    case: ['#e9e4dc', 'metal'], wheels: ['#e9e4dc', 'turned'], keys: ['#e9e4dc', 'metal'], controls: ['#e9e4dc', 'metal'],
  },
  {
    id: 'aqua', name: 'Aqua', oneColor: true, ground: '#cfe0de', ink: '#1d4e4c', songB: '#2d6a67', waves: ['#86e6df', '#eef1f3'],
    case: ['#bfe3e0', 'metal'], wheels: ['#bfe3e0', 'turned'], keys: ['#bfe3e0', 'metal'], controls: ['#bfe3e0', 'metal'],
  },
];
