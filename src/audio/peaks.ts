export const PEAKS_PER_SECOND = 200;

/** The outline of a song, small enough to draw every frame. */
export function makePeaks(left: Float32Array, right: Float32Array, rate: number) {
  const hop = rate / PEAKS_PER_SECOND;
  const out = new Float32Array(Math.ceil(left.length / hop));
  let top = 0.001;
  for (let i = 0; i < out.length; i++) {
    const end = Math.min(left.length, Math.floor((i + 1) * hop));
    let p = 0;
    for (let j = Math.floor(i * hop); j < end; j += 2) p = Math.max(p, Math.abs(left[j]), Math.abs(right[j]));
    out[i] = p;
    top = Math.max(top, p);
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.pow(out[i] / top, 1.4);
  return out;
}
