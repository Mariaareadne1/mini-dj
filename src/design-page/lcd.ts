import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Engine } from '../audio/engine.ts';
import type { Side } from '../audio/mixer.ts';
import type { DeckState } from '../deck/state.ts';

/** The deck's screen, drawn to fit whatever size each shape gives it. */
export class Lcd {
  readonly texture: CanvasTexture;
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private big = false;

  constructor(
    private deck: DeckState,
    private engine: Engine,
  ) {
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  fit([width, height]: [number, number]) {
    this.big = height > 30;
    this.canvas.width = 1200;
    this.canvas.height = Math.round((1200 * height) / width);
    this.texture.dispose();
  }

  /** `held` is the song on a shared wheel, or null when each song has its own. */
  draw(colors: [string, string], held: Side | null) {
    const { g, canvas, engine, deck, big } = this;
    const W = canvas.width;
    const H = canvas.height;
    const u = Math.min(H / 12.4, W / 30);
    const left = u * 7.2;
    const middle = left + (W - left) / 2;
    const bar = Math.max(u * 0.33, 8);
    const count = Math.ceil((W - left) / bar);
    const seconds = big ? 4.4 : 3.2;
    g.globalAlpha = 1;
    g.fillStyle = '#08090a';
    g.fillRect(0, 0, W, H);

    for (const s of [0, 1] as Side[]) {
      const d = deck.sides[s];
      const y = H * (s ? 0.73 : 0.27);
      const dim = held === null || held === s ? 1 : 0.4;
      const write = (text: string, size: number, dy: number, alpha = 1) => {
        g.font = `600 ${u * size}px "Inter Tight Variable", sans-serif`;
        g.globalAlpha = alpha * dim;
        g.fillText(text, u * 1.3, y + u * dy);
      };
      g.fillStyle = colors[s];
      const bpm = deck.bpm(s)?.toFixed(1) ?? '--';
      const label = d.cue ? 'cue on' : 'bpm';
      if (big) {
        write(s ? 'Song B' : 'Song A', 1.3, -1.4);
        write(bpm, 1.9, 0.7);
        write(label, 1, 2.2, 0.55);
      } else {
        write(bpm, 2, 0.25);
        write(label, 1.15, 1.75, 0.55);
      }
      if (!d.song) continue;

      const { peaks, seconds: length } = d.song;
      const step = (seconds / count) * (1 + d.pitch * 0.08);
      const now = engine.time(s) / step;
      const base = Math.floor(now);
      for (let i = 0; i <= count + 1; i++) {
        const k = base + i - Math.floor(count / 2);
        const x = middle + (k - now) * bar;
        if (x < left || x + bar > W - u * 0.3) continue;
        const t = (((k * step) % length) + length) % length;
        const from = Math.floor(t * 200);
        let peak = 0;
        for (let q = from; q < Math.max(from + 1, Math.floor((t + step) * 200)); q++) peak = Math.max(peak, peaks[q] ?? 0);
        const h = u * 0.15 + peak * H * 0.38;
        g.globalAlpha = (x < middle ? 0.42 : 1) * dim;
        g.fillRect(x, y - h / 2, bar * 0.6, h);
      }
    }
    g.globalAlpha = 1;
    g.fillStyle = '#fff';
    g.fillRect(middle - 2, H * 0.05, 4, H * 0.9);
    this.texture.needsUpdate = true;
  }
}
