import type { DeckState } from '../deck/state.ts';

/** One line of help at a time, for whatever comes next in a mix. */
export function guide(deck: DeckState, touch: boolean, tall: boolean): string {
  const [a, b] = deck.sides;
  const where = tall ? ['at the top', 'at the bottom'] : ['on the left', 'on the right'];
  if (a.held || b.held) return '';
  if (!a.playing && !b.playing) return touch ? `Tap the play key ${where[0]}` : `Press the play key ${where[0]}, or Q`;
  if (!a.playing || !b.playing) {
    return `Now start the one ${where[a.playing ? 1 : 0]}`;
  }
  const { state, gap } = deck.match();
  if (state === 'no beat') return '';
  if (state === 'tempo') {
    const slow = deck.bpm(0)! < deck.bpm(1)! ? 'A' : 'B';
    return `${slow} is slower. Press sync, or slide its speed fader until the numbers match`;
  }
  if (state === 'gap') return `${gap > 0 ? 'A' : 'B'} is behind. Push the edge of its platter to catch it up`;
  return Math.abs(deck.fade) < 0.9 ? 'In time. Blend from one side to the other' : 'In time';
}
