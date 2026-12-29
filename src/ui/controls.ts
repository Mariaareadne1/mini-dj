import type { Side } from '../audio/mixer.ts';
import { centerOf, KNOB, PITCH, type Control } from '../deck/layout.ts';
import type { DeckScene } from '../deck/scene.ts';
import { PITCH_RANGE, type DeckState } from '../deck/state.ts';

/**
 * Real buttons and sliders behind the picture, for screen readers and the Tab key.
 * They stay invisible, and the one in focus gets a ring around it on the deck.
 */
export function addControls(root: HTMLElement, deck: DeckState, scene: DeckScene, onSync: () => void) {
  const ring = document.createElement('div');
  ring.className = 'ring';
  ring.hidden = true;
  document.body.append(ring);
  const updates: (() => void)[] = [];

  const size = (c: Control) => (c.kind === 'point' || c.kind === 'play' ? 14 : c.kind === 'blend' ? 32 : c.kind === 'pitch' ? 2 * PITCH.travel + 10 : c.kind === 'knob' ? KNOB.x * 1.8 : 14);
  const ringed = (el: HTMLElement, c: Control) => {
    el.addEventListener('focus', () => {
      if (!el.matches(':focus-visible')) return;
      const [x, y] = centerOf(c);
      const [px, py] = scene.toPage(x, y);
      const [qx, qy] = scene.toPage(x + size(c) / 2, y);
      const d = Math.hypot(qx - px, qy - py) * 2;
      Object.assign(ring.style, { left: `${px}px`, top: `${py}px`, width: `${d}px`, height: `${d}px` });
      ring.hidden = false;
    });
    el.addEventListener('blur', () => (ring.hidden = true));
  };

  const button = (label: string, c: Control, act: () => void, pressed?: () => boolean) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.addEventListener('click', act);
    ringed(el, c);
    if (pressed) updates.push(() => el.setAttribute('aria-pressed', String(pressed())));
    root.append(el);
  };
  const range = (label: string, c: Control, get: () => number, set: (v: number) => void, say: (v: number) => string) => {
    const el = document.createElement('input');
    el.type = 'range';
    el.min = '-1';
    el.max = '1';
    el.step = '0.025';
    el.setAttribute('aria-label', label);
    el.addEventListener('input', () => set(Number(el.value)));
    ringed(el, c);
    updates.push(() => {
      el.value = String(get());
      el.setAttribute('aria-valuetext', say(get()));
    });
    root.append(el);
  };

  for (const side of [0, 1] as Side[]) {
    const n = 'AB'[side];
    const d = () => deck.sides[side];
    button(`Play ${n}`, { kind: 'play', side }, () => deck.play(side), () => d().playing);
    for (let index = 0; index < 4; index++) button(`${n}, jump to point ${index + 1}`, { kind: 'point', side, index }, () => deck.point(side, index));
    button(`Listen to ${n} only`, { kind: 'cue', side }, () => deck.toggleCue(side), () => d().cue);
    range(`Speed of ${n}`, { kind: 'pitch', side }, () => d().pitch, (v) => deck.setPitch(side, v), (v) => `${(v * PITCH_RANGE * 100).toFixed(1)} percent, ${deck.bpm(side)?.toFixed(1) ?? 'unknown'} BPM`);
    range(`Tone of ${n}`, { kind: 'knob', side }, () => d().tone, (v) => deck.setTone(side, v), (v) => (v === 0 ? 'open' : v < 0 ? `${Math.round(-v * 100)} percent darker` : `${Math.round(v * 100)} percent thinner`));
  }
  button('Sync the two songs', { kind: 'sync' }, onSync, () => deck.synced);
  range('Crossfader', { kind: 'blend' }, () => deck.fade, (v) => deck.setFade(v), (v) => (v === 0 ? 'middle' : `${Math.round(Math.abs(v) * 100)} percent toward ${v < 0 ? 'A' : 'B'}`));

  return () => updates.forEach((u) => u());
}
