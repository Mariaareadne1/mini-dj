import '@fontsource-variable/inter-tight';
import './style.css';
import { Engine } from '../audio/engine.ts';
import { LOOP_RATE, makeLoopA, makeLoopB } from '../audio/loops.ts';
import type { Side } from '../audio/mixer.ts';
import { makePeaks } from '../audio/peaks.ts';
import { DeckState } from '../deck/state.ts';
import { COLORS, dressed, MATERIALS, nameOf, oneWheel, PARTS, SHAPES, shapeOf, type Design, type Finish, type Material, type PartId } from './catalog.ts';
import { ICONS } from './icons.ts';
import { Lcd } from './lcd.ts';
import { fromCode, toCode } from './link.ts';
import { LOOKS } from './looks.ts';
import { Player } from './player.ts';
import { Stage } from './stage.ts';

const HOME = 'https://mariashowalter.com/mini-dj/design/';
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;

const engine = new Engine();
const deck = new DeckState(engine);
const lcd = new Lcd(deck, engine);
const stage = new Stage($<HTMLCanvasElement>('#deck'), lcd);
const player = new Player(stage, deck, engine, lcd);

let design: Design = fromCode(location.hash) ?? { shape: 'flip', look: 'hotpink', changed: {} };
let part: PartId = 'case';
let listed: PartId | null = null;
let asked = 0;

/* Choices */

function radios(box: HTMLElement, name: string, items: { value: string; label: string; art?: string; style?: string }[], choose: (value: string) => void) {
  box.replaceChildren(
    ...items.map(({ value, label, art, style }) => {
      const el = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = name;
      input.value = value;
      input.addEventListener('change', () => choose(value));
      const text = document.createElement('span');
      text.textContent = label;
      el.append(input);
      if (art !== undefined) {
        const picture = document.createElement('i');
        picture.innerHTML = art;
        if (style) picture.style.cssText = style;
        el.append(picture);
      }
      el.append(text);
      return el;
    }),
  );
}
const check = (box: HTMLElement, value: string) => {
  for (const input of box.querySelectorAll('input')) input.checked = input.value === value;
};

radios($('#shapes'), 'shape', SHAPES.map((s) => ({ value: s.id, label: s.name, art: ICONS[s.id] })), (id) => {
  design = { ...design, shape: id as Design['shape'] };
  void update();
});
const swatches = (oneColor: boolean) =>
  LOOKS.filter((l) => !!l.oneColor === oneColor).map((l) => ({ value: l.id, label: l.name, art: '', style: `--case:${l.case[0]};--wheel:${l.wheels[0]}` }));
const chooseLook = (id: string) => {
  design = { ...design, look: id, changed: {} };
  void update();
};
radios($('#looks'), 'look', swatches(false), chooseLook);
radios($('#colors'), 'look', swatches(true), chooseLook);

radios($('#parts'), 'part', PARTS.map((p) => ({ value: p.id, label: p.name })), (id) => {
  part = id as PartId;
  showPart();
});
const change = (finish: Finish) => {
  design = { ...design, changed: { ...design.changed, [part]: finish } };
  void update();
};
const current = () => dressed(design)[part];
radios($('#paints'), 'paint', COLORS.map(([hex, label]) => ({ value: hex, label, art: '', style: `--paint:${hex}` })), (hex) => change([hex, usable(current()[1])]));
$<HTMLInputElement>('#custom').addEventListener('input', (e) => change([(e.target as HTMLInputElement).value, usable(current()[1])]));
$('#reset').addEventListener('click', () => {
  design = { ...design, changed: {} };
  void update();
});

/** A look can use a finish that isn't offered for that part, like rubber keys. The nearest one stands in. */
function usable(m: Material): Material {
  const offered: readonly Material[] = PARTS.find((p) => p.id === part)!.materials;
  return offered.includes(m) ? m : offered.includes('plastic') ? 'plastic' : offered[0];
}

function showPart() {
  const [color, material] = current();
  check($('#parts'), part);
  // Only rebuilt for another part, so the keyboard keeps its place in the list.
  if (listed !== part) {
    listed = part;
    const offered = PARTS.find((p) => p.id === part)!.materials;
    radios($('#materials'), 'material', offered.map((m) => ({ value: m, label: MATERIALS[m] })), (m) => change([current()[0], m as Material]));
  }
  check($('#materials'), material);
  check($('#paints'), color);
  $<HTMLInputElement>('#custom').value = color;
  $('#reset').hidden = !Object.keys(design.changed).length;
}

/* The deck */

const wait = $('#wait');

async function update() {
  const mine = ++asked;
  const look = dressed(design);
  check($('#shapes'), design.shape);
  check($('#looks'), design.look);
  check($('#colors'), design.look);
  showPart();
  $('#name').textContent = nameOf(design);
  $('#note').textContent = shapeOf(design).note;
  $('#swap').hidden = !oneWheel(design.shape);
  document.documentElement.style.setProperty('--ground', look.ground);
  document.documentElement.classList.toggle('dark', !!look.dark);
  $<HTMLMetaElement>('meta[name=theme-color]').content = look.ground;
  try {
    history.replaceState(null, '', `#${toCode(design)}`);
  } catch {
    // Some embedded pages can't change their address. The link still works from Share.
  }
  if (stage.model?.id !== design.shape) {
    const slow = setTimeout(() => (wait.textContent = 'Loading the deck'), 250);
    try {
      const model = await stage.load(design.shape);
      if (mine !== asked) return;
      stage.show(model);
    } catch {
      if (mine === asked) wait.textContent = 'The deck didn’t load. Choose a shape to try again.';
      return;
    } finally {
      clearTimeout(slow);
    }
  }
  wait.textContent = '';
  stage.paint(look);
  if (oneWheel(design.shape)) player.hold(player.held);
}

const fit = () => {
  const { width, height } = stage.canvas.getBoundingClientRect();
  stage.margin = [$('header').offsetHeight + 16, $('#caption').offsetHeight + 20];
  stage.resize(width, height);
};
new ResizeObserver(fit).observe(stage.canvas);

/* Playing */

function loadLoops() {
  [makeLoopA, makeLoopB].forEach((make, i) => {
    const loop = make();
    const side = i as Side;
    engine.send({ type: 'load', side, track: { left: loop.left, right: loop.right, rate: LOOP_RATE, loop: true } });
    const peaks = makePeaks(loop.left, loop.right, LOOP_RATE);
    deck.setSong(side, { name: `${loop.bpm} BPM loop`, seconds: loop.left.length / LOOP_RATE, loop: true, beat: { bpm: loop.bpm, offset: 0 }, peaks });
  });
}
const playing = () => deck.sides.some((d) => d.playing);
$('#play').addEventListener('click', () => {
  const on = !playing();
  if (on && !deck.synced) deck.sync();
  for (const s of [0, 1] as Side[]) deck.play(s, on);
});
deck.changed = () => {
  $('#play').textContent = playing() ? 'Stop' : 'Play it';
  stage.wake(400);
};
$('#swap').addEventListener('click', () => player.hold(player.held ? 0 : 1));
player.onHold = () => ($('#swap').textContent = `Wheel: ${player.held ? 'B' : 'A'}`);

$('#surprise').addEventListener('click', () => {
  const other = <T extends { id: string }>(list: readonly T[], not: string) => {
    const rest = list.filter((x) => x.id !== not);
    return rest[Math.floor(Math.random() * rest.length)];
  };
  design = { shape: other(SHAPES, design.shape).id, look: other(LOOKS, design.look).id, changed: {} };
  void update();
});

/* Sharing */

const share = $<HTMLDialogElement>('#share');
share.addEventListener('click', (e) => {
  if (e.target === share) share.close();
});
const link = () => `${HOME}#${toCode(design)}`;
let file: File | null = null;

async function showPicture() {
  const canvas = stage.picture(nameOf(design), 'mariashowalter.com/mini-dj');
  const picture = share.querySelector('img')!;
  picture.src = canvas.toDataURL('image/jpeg', 0.9);
  picture.alt = nameOf(design);
  share.querySelector('h2')!.textContent = nameOf(design);
  share.showModal();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  file = blob && new File([blob], `mini-dj-${toCode(design).split('~')[0]}.png`, { type: 'image/png' });
}

function flash(button: HTMLElement, text: string) {
  const usual = (button.dataset.usual ??= button.textContent!);
  button.textContent = text;
  setTimeout(() => (button.textContent = usual), 1800);
}

$('#open-share').addEventListener('click', () => {
  if (!stage.model) return;
  $('#send').hidden = !('share' in navigator);
  $<HTMLInputElement>('#link').value = link();
  void showPicture();
});
$('#copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link());
    flash($('#copy'), 'Copied');
  } catch {
    $<HTMLInputElement>('#link').select();
    flash($('#copy'), 'Press copy');
  }
});
$('#save').addEventListener('click', () => {
  if (!file) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
});
$('#send').addEventListener('click', () => {
  const message: ShareData = { title: 'mini DJ', text: `My mini DJ: ${nameOf(design)}`, url: link() };
  if (file && navigator.canShare?.({ files: [file] })) message.files = [file];
  // Closing the share sheet counts as an error, and needs no message.
  navigator.share(message).catch(() => {});
});

/* Go */

addEventListener('hashchange', () => {
  const next = fromCode(location.hash);
  if (!next || toCode(next) === toCode(design)) return;
  design = next;
  void update();
});

const frame = (now: number) => {
  requestAnimationFrame(frame);
  player.frame(now);
};
// The deck's screen and pictures use this font, so they are drawn again once it's here.
document.fonts.load('600 62px "Inter Tight Variable"', '0').then(() => stage.wake(), () => {});
fit();
player.onHold();
void update();
requestAnimationFrame(frame);
setTimeout(loadLoops, 60);
