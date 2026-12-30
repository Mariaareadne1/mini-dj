import type { ShapeId } from './catalog.ts';

const draw = (inner: string) =>
  `<svg viewBox="0 0 78 42" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

/** A small drawing of each shape. */
export const ICONS: Record<ShapeId, string> = {
  original: draw('<rect x="2" y="4" width="74" height="34" rx="4"/><circle cx="21" cy="17" r="10"/><circle cx="57" cy="17" r="10"/><path d="M7 33h22M49 33h22M34 9h10"/>'),
  wheel: draw('<rect x="11" y="2" width="56" height="38" rx="8"/><circle cx="30" cy="18" r="13"/><circle cx="53" cy="20" r="2"/><circle cx="60" cy="20" r="2"/><path d="M50 9h12M17 35h24M49 35h12"/>'),
  big: draw('<rect x="2" y="2" width="74" height="38" rx="4"/><rect x="6" y="6" width="66" height="14" rx="2"/><circle cx="13" cy="30" r="7"/><circle cx="65" cy="30" r="7"/><path d="M25 34h28"/>'),
  pebble: draw('<rect x="2" y="6" width="74" height="30" rx="15"/><circle cx="17" cy="21" r="10"/><circle cx="61" cy="21" r="10"/><path d="M33 13h12M34 30h10"/>'),
  round: draw('<circle cx="39" cy="21" r="19.5"/><circle cx="39" cy="21" r="16.5"/><circle cx="39" cy="21" r="10"/><path d="M29 11a14 14 0 0 1 20 0"/>'),
  thumbs: draw('<rect x="1" y="4" width="76" height="34" rx="12"/><circle cx="13" cy="16" r="8"/><circle cx="65" cy="16" r="8"/><rect x="23" y="8" width="32" height="18" rx="2"/><path d="M27 32h24"/>'),
  flip: draw('<path d="M16 20 20 2h38l4 18z"/><rect x="11" y="22" width="56" height="18" rx="4"/><ellipse cx="25" cy="30" rx="8" ry="5"/><ellipse cx="53" cy="30" rx="8" ry="5"/>'),
};
