import '@fontsource-variable/inter-tight';
import './style.css';
import { Engine } from './audio/engine.ts';
import { LOOP_RATE, makeLoopA, makeLoopB } from './audio/loops.ts';
import type { Side } from './audio/mixer.ts';
import { makePeaks } from './audio/peaks.ts';
import { findBeat } from './audio/tempo.ts';
import { Hands } from './deck/hands.ts';
import { METALS } from './deck/metals.ts';
import { DeckScene } from './deck/scene.ts';
import { Screen } from './deck/screen.ts';
import { DeckState } from './deck/state.ts';
import { addControls } from './ui/controls.ts';
import { guide } from './ui/guide.ts';
import { listenToKeys } from './ui/keys.ts';
import { followOldLink } from './ui/waitlist.ts';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const touch = matchMedia('(pointer: coarse)').matches;
const engine = new Engine();
const deck = new DeckState(engine);
const line = $('#guide');
let notice = '';
let noticeUntil = 0;

const say = (text: string, ms = 5000) => {
  notice = text;
  noticeUntil = performance.now() + ms;
};

/* Songs */

const names = [$('#song-a'), $('#song-b')];
const picker = $<HTMLInputElement>('#file');
let picking: Side = 0;

function loadLoop(side: Side) {
  const loop = side === 0 ? makeLoopA() : makeLoopB();
  const peaks = makePeaks(loop.left, loop.right, LOOP_RATE);
  engine.send({ type: 'load', side, track: { left: loop.left, right: loop.right, rate: LOOP_RATE, loop: true } });
  deck.setSong(side, { name: `${loop.bpm} BPM loop`, seconds: loop.left.length / LOOP_RATE, loop: true, beat: { bpm: loop.bpm, offset: 0 }, peaks });
}

async function loadFile(side: Side, file: File) {
  say(`Reading ${file.name}`, 60000);
  try {
    const sound = await engine.decode(file);
    // Copied, because sending them to the audio thread must not empty the originals.
    const left = sound.getChannelData(0).slice();
    const right = (sound.numberOfChannels > 1 ? sound.getChannelData(1) : left).slice();
    const beat = findBeat(left, sound.sampleRate);
    const peaks = makePeaks(left, right, sound.sampleRate);
    engine.send({ type: 'load', side, track: { left, right, rate: sound.sampleRate, loop: false } });
    deck.setSong(side, { name: file.name.replace(/\.[^.]+$/, ''), seconds: sound.duration, loop: false, beat, peaks });
    if (beat) say(`${'AB'[side]} is ready`, 2500);
    else say(`${'AB'[side]} is ready, but I couldn't find a steady beat in it`);
  } catch {
    say(`${file.name} couldn't be read. Try an MP3, WAV or M4A`);
  }
}

names.forEach((el, i) =>
  el.addEventListener('click', () => {
    picking = i as Side;
    void engine.start();
    picker.click();
  }),
);
picker.addEventListener('change', () => {
  const file = picker.files?.[0];
  if (file) void loadFile(picking, file);
  picker.value = '';
});

/* The deck */

const canvas = $<HTMLCanvasElement>('#deck');

function sync() {
  const result = deck.sync();
  if (result === 'no beat') say('Sync needs a steady beat in both songs');
  if (result === 'too far') say('These two are too far apart in speed to sync');
}

async function begin() {
  const screen = new Screen(deck, engine);
  const scene = new DeckScene(canvas, deck, engine, screen);
  const refresh = addControls($('#controls'), deck, scene, sync);
  // The screen can draw in any font, so a missing one shouldn't stop the deck.
  const font = document.fonts.load('600 62px "Inter Tight Variable"', '0').catch(() => {});
  await Promise.all([scene.load(import.meta.env.BASE_URL), font]);
  const saved = (side: Side, i: number) => say(`Point ${i + 1} on ${'AB'[side]} saved here`, 2000);
  new Hands(canvas, deck, scene, saved, sync);
  listenToKeys(deck, scene, saved, sync);

  const fit = () => {
    const bottom = innerHeight - $('footer').getBoundingClientRect().top;
    // Only a narrow screen has the waitlist button above the deck. Elsewhere it sits in the corner.
    const top = innerWidth <= 620 ? $('#wait-open').getBoundingClientRect().bottom : 0;
    scene.resize(innerWidth, innerHeight, top + (top ? 12 : 24), bottom);
  };
  new ResizeObserver(fit).observe(document.body);
  addEventListener('resize', fit);
  fit();

  const swatches = $('#metals');
  const choose = (id: string) => {
    const m = METALS.find((x) => x.id === id) ?? METALS[0];
    scene.setMetal(m);
    document.documentElement.style.setProperty('--ground', m.ground);
    document.querySelector('meta[name=theme-color]')!.setAttribute('content', m.ground);
  };
  for (const m of METALS) {
    const label = document.createElement('label');
    label.title = m.name;
    label.style.setProperty('--metal', m.metal);
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'metal';
    input.value = m.id;
    input.checked = m === METALS[0];
    input.setAttribute('aria-label', m.name);
    input.addEventListener('change', () => choose(m.id));
    label.append(input);
    swatches.append(label);
  }

  deck.changed = () => {
    refresh();
    scene.wake();
    deck.sides.forEach((d, i) => {
      const text = d.song?.name ?? 'Loading';
      const span = names[i].querySelector('span')!;
      if (span.textContent !== text) span.textContent = text;
    });
  };

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') scene.lean((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  });

  // Dropping a song on the left or right half puts it on that side.
  const sideAt = (e: DragEvent): Side => ((scene.toDeck(e.clientX, e.clientY)?.[0] ?? e.clientX - innerWidth / 2) < 0 ? 0 : 1);
  addEventListener('dragover', (e) => {
    e.preventDefault();
    say(`Drop it on ${'AB'[sideAt(e)]}`, 400);
  });
  addEventListener('drop', (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files[0];
    if (file) void loadFile(sideAt(e), file);
  });

  let guided = 0;
  const frame = (now: number) => {
    requestAnimationFrame(frame);
    engine.report.playing.forEach((on, i) => {
      const d = deck.sides[i];
      if (!on && d.playing && d.song && !d.song.loop && engine.report.time[i] > d.song.seconds - 0.1) deck.songEnded(i as Side);
    });
    scene.frame(now);
    // The line of help changes a few times a second at most, so it can be read.
    if (now - guided > 350) {
      guided = now;
      const text = now < noticeUntil ? notice : guide(deck, touch, scene.tall);
      if (line.textContent !== text) line.textContent = text;
    }
  };
  deck.changed();
  requestAnimationFrame(frame);
  document.body.classList.add('ready');
  // The loops are made right here, after the deck is on screen.
  setTimeout(() => {
    loadLoop(0);
    setTimeout(() => loadLoop(1), 20);
  }, 60);
}

followOldLink();
addEventListener('hashchange', followOldLink);

const help = $<HTMLDialogElement>('#help');
$('#help-open').addEventListener('click', () => help.showModal());
help.addEventListener('click', (e) => {
  if (e.target === help) help.close();
});

begin().catch((error) => {
  console.error(error);
  line.textContent = 'This browser can’t show the deck. Try a recent Chrome, Safari or Firefox.';
  document.body.classList.add('ready');
});
