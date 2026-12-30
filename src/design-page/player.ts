import type { Engine } from '../audio/engine.ts';
import type { Side } from '../audio/mixer.ts';
import { TURN_SECONDS, type DeckState } from '../deck/state.ts';
import { oneWheel, type ShapeId } from './catalog.ts';
import type { Lcd } from './lcd.ts';
import type { Part, Stage } from './stage.ts';

/** How far a knob turns each way, in radians. */
const KNOB = 2.44;
/** How far the outer ring turns from the middle to all A or all B. */
const RING = 1.05;
const REST = { a: 0.5, b: -0.35 };

type Grab = { move(x: number, y: number): void; end(): void };
type Touch = { grab: Grab | null; turning: boolean; x: number; y: number };

const turnBetween = (from: number, to: number) => to - from - Math.round((to - from) / (2 * Math.PI)) * 2 * Math.PI;
/** A mark printed on a key or fader answers for the part it is on. */
const partName = (p: Part) => p.name.replace(/_(arrow|bar|letter|line|dot|mark)$/, '');

/** Makes the deck on the stage playable, and moves its parts to match the sound. */
export class Player {
  /** The song on the wheel, on shapes with only one. */
  held: Side = 0;
  onHold: () => void = () => {};
  private pressed = new Set<string>();
  private touches = new Map<number, Touch>();
  private looked = 0;

  constructor(
    private stage: Stage,
    private deck: DeckState,
    private engine: Engine,
    private lcd: Lcd,
  ) {
    const { canvas } = stage;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
  }

  private get shape(): ShapeId {
    return this.stage.model!.id;
  }

  hold(side: Side) {
    this.held = side;
    if (this.stage.model && oneWheel(this.shape)) this.stage.hold(side);
    this.onHold();
  }

  /**
   * Round keeps song A on the left and song B on the right. One wheel hands its keys and
   * knobs to whichever song is on the wheel, but each song keeps its own play button.
   */
  private sideOf(name: string): Side {
    if (this.shape === 'wheel' && !name.startsWith('play')) return this.held;
    return name.includes('_b') ? 1 : 0;
  }

  private wheelSide(p: Part): Side {
    if (oneWheel(this.shape)) return this.held;
    return p.spin === 'b' ? 1 : 0;
  }

  private isSpeed = (name: string) => name.startsWith('speed') || (this.shape === 'wheel' && name.startsWith('knob_b'));

  private tap(p: Part) {
    const { deck } = this;
    const name = partName(p);
    const side = this.sideOf(name);
    this.pressed.add(name);
    setTimeout(() => {
      this.pressed.delete(name);
      this.stage.wake();
    }, 130);
    if (p.tap === 'swap') this.hold(this.held ? 0 : 1);
    else if (name.startsWith('song_')) this.hold(name === 'song_b' ? 1 : 0);
    else if (name.startsWith('play')) deck.play(side);
    else if (name.startsWith('pad')) deck.point(side, Number(name.at(-1)));
    else if (name.startsWith('edge')) deck.point(side, 2 + Number(name.at(-1)));
    else if (name.startsWith('cue')) deck.toggleCue(side);
    else if (name.startsWith('tone')) {
      // A tone button steps through less treble, normal and less bass.
      const { tone } = deck.sides[side];
      deck.setTone(side, tone < -0.1 ? 0.55 : tone > 0.1 ? 0 : -0.55);
    } else if (name === 'sync') deck.sync();
    this.stage.wake(500);
  }

  /** Follows a finger around a center on the deck. */
  private around(center: [number, number], x: number, y: number, turned: (by: number) => void, end = () => {}): Grab {
    const angle = (px: number, py: number) => {
      const at = this.stage.toDeck(px, py);
      return at && Math.atan2(at[1] - center[1], at[0] - center[0]);
    };
    let last = angle(x, y) ?? 0;
    return {
      move: (px, py) => {
        const now = angle(px, py);
        if (now === null) return;
        turned(turnBetween(last, now));
        last = now;
      },
      end,
    };
  }

  /** What dragging a part does, or null for parts that are only pressed. */
  private grab(p: Part, x: number, y: number): Grab | null {
    const { deck, stage } = this;
    const name = partName(p);
    const side = this.sideOf(name);

    if (p.spin && p.tap !== 'swap') {
      const on = this.wheelSide(p);
      const [cx, cy] = stage.model!.by.get(`platter_${p.spin}`)!.at;
      deck.hold(on);
      return this.around([cx, cy], x, y, (by) => deck.drag(on, (-by / (2 * Math.PI)) * TURN_SECONDS), () => deck.release(on));
    }
    if (p.collar) {
      let fade = deck.fade;
      return this.around([0, 0], x, y, (by) => {
        fade = Math.max(-1, Math.min(1, fade + by / RING));
        deck.setFade(fade);
      });
    }
    if (p.knob) {
      const speed = this.isSpeed(name);
      const from = speed ? deck.sides[side].pitch : deck.sides[side].tone;
      return {
        move: (px, py) => {
          const v = from + (y - py + px - x) / 90;
          if (speed) deck.setPitch(side, v);
          else deck.setTone(side, v);
        },
        end: () => {},
      };
    }
    if (p.slide) {
      const [travel, upright, cx, cy] = p.slide;
      const along = (px: number, py: number) => {
        const at = stage.toDeck(px, py);
        return at && (upright ? at[1] - cy : at[0] - cx) / travel;
      };
      const blend = name === 'blend';
      const offset = (blend ? deck.fade : deck.sides[side].pitch) - (along(x, y) ?? 0);
      return {
        move: (px, py) => {
          const v = along(px, py);
          if (v === null) return;
          if (blend) deck.setFade(v + offset);
          else deck.setPitch(side, v + offset);
        },
        end: () => {},
      };
    }
    return null;
  }

  private playable = (p: Part | null): p is Part => !!p && !!(p.spin || p.knob || p.slide || p.collar || p.press || p.name.startsWith('edge'));

  private down(e: PointerEvent) {
    if (!this.stage.model) return;
    const { canvas } = this.stage;
    canvas.setPointerCapture(e.pointerId);
    const p = this.stage.pick(e.clientX, e.clientY);
    const on = this.playable(p);
    const grab = on ? this.grab(p, e.clientX, e.clientY) : null;
    if (on && !grab) this.tap(p);
    this.touches.set(e.pointerId, { grab, turning: !on, x: e.clientX, y: e.clientY });
    canvas.classList.add('held');
  }

  private move(e: PointerEvent) {
    const t = this.touches.get(e.pointerId);
    if (!t) {
      if (e.pointerType !== 'mouse' || performance.now() - this.looked < 60) return;
      this.looked = performance.now();
      this.stage.canvas.classList.toggle('playable', this.playable(this.stage.pick(e.clientX, e.clientY)));
      return;
    }
    if (t.grab) t.grab.move(e.clientX, e.clientY);
    else if (t.turning) this.stage.orbit(e.clientX - t.x, e.clientY - t.y);
    t.x = e.clientX;
    t.y = e.clientY;
    this.stage.wake(400);
  }

  private up(e: PointerEvent) {
    this.touches.get(e.pointerId)?.grab?.end();
    this.touches.delete(e.pointerId);
    if (!this.touches.size) this.stage.canvas.classList.remove('held');
  }

  frame(now: number) {
    const { stage, engine } = this;
    if (!stage.model || document.hidden) return;
    const moving = engine.report.speed.some((s) => Math.abs(s) > 0.001);
    if (!moving && now > stage.busyUntil) return;
    for (const p of stage.model.parts) this.pose(p);
    this.lcd.draw(stage.look.waves, oneWheel(this.shape) ? this.held : null);
    stage.draw();
  }

  private pose(p: Part) {
    const { deck, engine, stage } = this;
    const { mesh } = p;
    const name = partName(p);
    const side = this.sideOf(name);
    const d = deck.sides[side];

    if (p.spin) mesh.rotation.z = REST[p.spin] - (engine.time(this.wheelSide(p)) / TURN_SECONDS) * Math.PI * 2;
    else if (p.knob) mesh.rotation.z = -(this.isSpeed(name) ? d.pitch : d.tone) * KNOB;
    else if (p.collar) mesh.rotation.z = deck.fade * RING;
    else if (p.slide) {
      const [travel, axis] = p.slide;
      mesh.position.setComponent(axis, p.slide[axis ? 3 : 2] + (name === 'blend' ? deck.fade : d.pitch) * travel);
    } else if (p.sw) {
      const left = p.sw[this.held] - mesh.position.x;
      mesh.position.x += left * 0.35;
      if (Math.abs(left) > 0.05) stage.wake(60);
    }

    if (p.press) {
      const down =
        this.pressed.has(name) ||
        (name.startsWith('song_') && (name === 'song_b') === !!this.held) ||
        (name === 'sync' && deck.synced) ||
        (name.startsWith('cue') && d.cue);
      mesh.position.z += (p.home.z - (down ? 0.8 : 0) - mesh.position.z) * 0.4;
    }
    if (name === 'sync') stage.light(p, deck.synced);
    else if (name.startsWith('cue')) stage.light(p, d.cue);
  }
}
