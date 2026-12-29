import type { Side } from '../audio/mixer.ts';
import { centerOf, controlAt, KNOB, PITCH, PLATTER, BLEND, type Control } from './layout.ts';
import type { DeckScene } from './scene.ts';
import { TURN_SECONDS, type DeckState } from './state.ts';

type Grip = {
  control: Control;
  at: [number, number];
  /** What the control was set to when it was picked up, plus what the finger has added. */
  value: number;
  /** For a platter: the hand holds the record. For cue: a key was saved with it. */
  scratch: boolean;
  time: number;
  push: number;
  settle?: ReturnType<typeof setTimeout>;
};

export const partName = (c: Control) =>
  !('side' in c) ? c.kind : c.kind === 'point' ? `pad_${'ab'[c.side]}${c.index + 1}` : `${c.kind}_${'ab'[c.side]}`;

/** Mouse, pen and any number of fingers on the deck. */
export class Hands {
  private grips = new Map<number, Grip>();
  private lastTap = { name: '', time: 0 };

  constructor(
    private canvas: HTMLCanvasElement,
    private deck: DeckState,
    private scene: DeckScene,
    private onSave: (side: Side, index: number) => void,
    private onSync: () => void,
  ) {
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(type, (e) => this.up(e));
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private find(e: { clientX: number; clientY: number }) {
    const at = this.scene.toDeck(e.clientX, e.clientY);
    const control = at && controlAt(...at);
    return at && control ? { at, control } : null;
  }

  private down(e: PointerEvent) {
    if (e.button !== 0) return;
    const hit = this.find(e);
    if (!hit) return;
    e.preventDefault();
    this.canvas.setPointerCapture(e.pointerId);
    const { control, at } = hit;
    const grip: Grip = { control, at, value: 0, scratch: false, time: e.timeStamp, push: 0 };
    const name = partName(control);
    const twice = this.lastTap.name === name && e.timeStamp - this.lastTap.time < 320;
    this.lastTap = { name, time: e.timeStamp };
    this.canvas.style.cursor = 'grabbing';
    switch (control.kind) {
      case 'platter': {
        const [x, y] = centerOf(control);
        const d = this.deck.sides[control.side];
        // Like a real player: the top of the platter holds the record, the edge pushes it along.
        grip.scratch = !d.playing || Math.hypot(at[0] - x, at[1] - y) < PLATTER.grip;
        if (grip.scratch) this.deck.hold(control.side);
        break;
      }
      case 'knob':
        if (twice) this.deck.setTone(control.side, 0);
        grip.value = this.deck.sides[control.side].tone;
        break;
      case 'pitch':
        if (twice) this.deck.setPitch(control.side, 0);
        grip.value = this.deck.sides[control.side].pitch;
        break;
      case 'blend':
        if (twice) this.deck.setFade(0);
        grip.value = this.deck.fade;
        break;
      case 'cue':
        this.deck.toggleCue(control.side);
        break;
      case 'sync':
        this.onSync();
        break;
      case 'play':
        this.scene.press(name, true);
        this.deck.play(control.side);
        break;
      case 'point':
        this.scene.press(name, true);
        if (e.shiftKey || this.usingCue(control.side)) {
          this.deck.savePoint(control.side, control.index);
          this.onSave(control.side, control.index);
        }
        else this.deck.point(control.side, control.index);
        break;
    }
    this.grips.set(e.pointerId, grip);
    this.scene.wake();
  }

  /** Holding cue turns the next key into a save. Cue then goes back to how it was. */
  private usingCue(side: Side) {
    const cue = [...this.grips.values()].find((g) => g.control.kind === 'cue' && g.control.side === side);
    if (!cue) return false;
    if (!cue.scratch) this.deck.toggleCue(side);
    cue.scratch = true;
    return true;
  }

  private move(e: PointerEvent) {
    const grip = this.grips.get(e.pointerId);
    if (!grip) {
      if (e.pointerType === 'mouse') this.canvas.style.cursor = this.find(e) ? 'grab' : '';
      return;
    }
    const at = this.scene.toDeck(e.clientX, e.clientY);
    if (!at) return;
    const dx = at[0] - grip.at[0];
    const dy = at[1] - grip.at[1];
    const fine = e.shiftKey ? 0.2 : 1;
    const c = grip.control;
    if (c.kind === 'platter') {
      const [x, y] = centerOf(c);
      const rx = grip.at[0] - x;
      const ry = grip.at[1] - y;
      const r = Math.max(7, Math.hypot(rx, ry));
      // Clockwise is forward.
      const angle = -(rx * dy - ry * dx) / (r * r);
      const seconds = (angle / (Math.PI * 2)) * TURN_SECONDS;
      if (grip.scratch) this.deck.drag(c.side, seconds);
      else {
        const elapsed = Math.max(0.004, (e.timeStamp - grip.time) / 1000);
        grip.push += (Math.max(-0.12, Math.min(0.12, (seconds / elapsed) * 0.09)) - grip.push) * 0.35;
        this.deck.nudge(c.side, grip.push);
        clearTimeout(grip.settle);
        grip.settle = setTimeout(() => {
          grip.push = 0;
          this.deck.nudge(c.side, 0);
        }, 70);
      }
    } else if (c.kind === 'knob') {
      grip.value = limit(grip.value + ((dx + dy) / 26) * fine);
      this.deck.setTone(c.side, grip.value);
    } else if (c.kind === 'pitch') {
      grip.value = limit(grip.value + (dy / PITCH.travel) * fine);
      this.deck.setPitch(c.side, grip.value);
    } else if (c.kind === 'blend') {
      grip.value = limit(grip.value + (dx / BLEND.travel) * fine);
      this.deck.setFade(grip.value);
    }
    grip.at = at;
    grip.time = e.timeStamp;
    this.scene.wake();
  }

  private up(e: PointerEvent) {
    const grip = this.grips.get(e.pointerId);
    if (!grip) return;
    this.grips.delete(e.pointerId);
    clearTimeout(grip.settle);
    const c = grip.control;
    if (c.kind === 'platter') {
      if (grip.scratch) this.deck.release(c.side);
      else this.deck.nudge(c.side, 0);
    }
    if (c.kind === 'play' || c.kind === 'point') this.scene.press(partName(c), false);
    this.canvas.style.cursor = '';
    this.scene.wake();
  }

  private wheel(e: WheelEvent) {
    const c = this.find(e)?.control;
    if (!c || (c.kind !== 'knob' && c.kind !== 'pitch' && c.kind !== 'blend')) return;
    e.preventDefault();
    const by = -(e.deltaY + e.deltaX) / 900;
    if (c.kind === 'knob') this.deck.setTone(c.side, this.deck.sides[c.side].tone + by * (KNOB.turn / 2));
    else if (c.kind === 'pitch') this.deck.setPitch(c.side, this.deck.sides[c.side].pitch + by / 2);
    else this.deck.setFade(this.deck.fade - by);
  }
}

const limit = (v: number) => Math.max(-1, Math.min(1, v));
