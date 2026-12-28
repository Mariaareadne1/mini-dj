import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Engine } from '../audio/engine.ts';
import { PEAKS_PER_SECOND } from '../audio/peaks.ts';
import type { Metal } from './metals.ts';
import type { DeckState } from './state.ts';

const W = 918;
const H = 393;
const TEXT = 216;
const SECONDS = 3.2;
const BAR = 9;

/** The little screen: both songs scrolling past the needle, and how far apart the beats are. */
export class Screen {
  readonly texture: CanvasTexture;
  private canvas = document.createElement('canvas');
  private g: CanvasRenderingContext2D;

  constructor(
    private deck: DeckState,
    private engine: Engine,
  ) {
    this.canvas.width = W;
    this.canvas.height = H;
    this.g = this.canvas.getContext('2d')!;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.anisotropy = 8;
  }

  draw(metal: Metal) {
    const g = this.g;
    const orange = metal.id === 'moss' ? '#ffb52e' : '#ff6a1f';
    g.fillStyle = '#08090a';
    g.fillRect(0, 0, W, H);
    const middle = TEXT + (W - TEXT) / 2;
    ([0, 1] as const).forEach((s) => {
      const d = this.deck.sides[s];
      const color = s === 0 ? orange : '#eef1f3';
      const y = s === 0 ? 104 : H - 104;
      const now = this.engine.time(s);
      g.fillStyle = color;
      g.font = '600 62px "Inter Tight Variable", sans-serif';
      g.textBaseline = 'middle';
      g.textAlign = 'left';
      const bpm = this.deck.bpm(s);
      g.fillText(bpm ? bpm.toFixed(1) : '--', 38, y - 18);
      g.font = '600 32px "Inter Tight Variable", sans-serif';
      g.globalAlpha = d.cue ? 1 : 0.55;
      g.fillText(d.cue ? 'cue on' : 'bpm', 40, y + 34);
      g.globalAlpha = 1;
      if (!d.song) return;
      // Drawn in real time, not song time, so matched songs scroll at the same speed.
      const pace = 1 + d.pitch * 0.08;
      const count = Math.floor((W - TEXT) / BAR);
      const step = (SECONDS / count) * pace;
      const base = Math.floor(now / step);
      const shift = now / step - base;
      for (let i = 0; i <= count; i++) {
        const k = base + i - Math.floor(count / 2);
        let t = k * step;
        if (d.song.loop) t = ((t % d.song.seconds) + d.song.seconds) % d.song.seconds;
        const p0 = Math.floor(t * PEAKS_PER_SECOND);
        const p1 = Math.max(p0 + 1, Math.floor((t + step) * PEAKS_PER_SECOND));
        let peak = 0;
        for (let p = p0; p < p1; p++) peak = Math.max(peak, d.song.peaks[p] ?? 0);
        const x = middle + (k - base - shift) * BAR;
        if (x < TEXT) continue;
        const h = 5 + peak * 138;
        g.globalAlpha = x < middle ? 0.42 : 1;
        g.fillRect(x, y - h / 2, BAR - 4, h);
      }
      g.globalAlpha = 1;
    });
    const { state, gap } = this.deck.match();
    g.fillStyle = '#5a5e63';
    g.fillRect(middle - 1, 22, 2, H - 44);
    if (state === 'tempo' || state === 'gap' || state === 'in time') {
      const good = state === 'in time';
      const reach = (W - TEXT) / 2 - 30;
      g.fillStyle = '#5a5e63';
      g.fillRect(middle - reach, H / 2 - 1.5, reach * 2, 3);
      g.fillStyle = good ? '#7be08a' : '#eef1f3';
      const x = middle + gap * 2 * reach;
      g.beginPath();
      g.roundRect(x - (good ? 15 : 9), H / 2 - 15, good ? 30 : 18, 30, 9);
      g.fill();
    }
    this.texture.needsUpdate = true;
  }
}
