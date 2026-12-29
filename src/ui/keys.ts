import type { DeckScene } from '../deck/scene.ts';
import type { DeckState } from '../deck/state.ts';

/** Keys are matched by where they sit, so the two halves of any keyboard are the two decks. */
const POINTS: Record<string, [0 | 1, number]> = {
  Digit1: [0, 0],
  Digit2: [0, 1],
  Digit3: [0, 2],
  Digit4: [0, 3],
  Digit7: [1, 0],
  Digit8: [1, 1],
  Digit9: [1, 2],
  Digit0: [1, 3],
};
const PLAY: Record<string, 0 | 1> = { KeyQ: 0, KeyP: 1 };
const CUE: Record<string, 0 | 1> = { KeyW: 0, KeyO: 1 };
const NUDGE: Record<string, [0 | 1, number]> = { KeyA: [0, -0.04], KeyS: [0, 0.04], KeyK: [1, -0.04], KeyL: [1, 0.04] };
const PITCH: Record<string, [0 | 1, number]> = { KeyZ: [0, -1], KeyX: [0, 1], KeyN: [1, -1], KeyM: [1, 1] };
const TONE: Record<string, [0 | 1, number]> = { KeyE: [0, -1], KeyR: [0, 1], KeyU: [1, -1], KeyI: [1, 1] };

export function listenToKeys(deck: DeckState, scene: DeckScene, onSave: (side: 0 | 1, index: number) => void, onSync: () => void) {
  const pad = (s: number, i: number) => `pad_${'ab'[s]}${i + 1}`;

  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.code;
    const focus = document.activeElement;
    const onRange = focus instanceof HTMLInputElement && focus.type === 'range';
    if (k in PITCH) {
      const [s, by] = PITCH[k];
      deck.setPitch(s, step(deck.sides[s].pitch, by * (e.shiftKey ? 0.0125 : 0.05), 0.012));
    } else if (k in TONE) {
      const [s, by] = TONE[k];
      deck.setTone(s, step(deck.sides[s].tone, by * 0.08, 0.04));
    } else if ((k === 'ArrowLeft' || k === 'ArrowRight') && !onRange) {
      deck.setFade(deck.fade + (k === 'ArrowLeft' ? -0.1 : 0.1));
      e.preventDefault();
    } else if (e.repeat) {
      return;
    } else if (k in POINTS) {
      const [s, i] = POINTS[k];
      scene.press(pad(s, i), true);
      if (e.shiftKey) {
        deck.savePoint(s, i);
        onSave(s, i);
      } else deck.point(s, i);
    } else if (k in PLAY) {
      scene.press(`play_${'ab'[PLAY[k]]}`, true);
      deck.play(PLAY[k]);
    } else if (k === 'KeyG') onSync();
    else if (k in CUE) deck.toggleCue(CUE[k]);
    else if (k in NUDGE) deck.nudge(...NUDGE[k]);
    else return;
    scene.wake();
  });

  addEventListener('keyup', (e) => {
    const k = e.code;
    if (k in POINTS) scene.press(pad(...POINTS[k]), false);
    else if (k in PLAY) scene.press(`play_${'ab'[PLAY[k]]}`, false);
    else if (k in NUDGE) deck.nudge(NUDGE[k][0], 0);
  });

  // A key let go while another window is in front never sends keyup.
  addEventListener('blur', () => {
    deck.nudge(0, 0);
    deck.nudge(1, 0);
  });
}

/** Steps past the notch at zero, which would otherwise swallow small moves. */
function step(from: number, by: number, notch: number) {
  const to = from + by;
  if (from === 0 && Math.abs(to) < notch) return Math.sign(by) * notch * 1.05;
  return to;
}
