import '@fontsource-variable/inter-tight';
import './style.css';
import { FORM } from '../ui/waitlist.ts';
import { METALS } from '../deck/metals.ts';

/** The flat color behind each deck in its picture, so the page can carry on from it. */
const GROUND: Record<string, string> = { silver: '#ccc8c5', black: '#c5c1bd', magenta: '#d4c4c3', pink: '#d6c9c6', turquoise: '#c3c9c4' };

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const decks = $('#decks');
const colors = $('#colors');

METALS.forEach((m, i) => {
  const picture = new Image(1600, 1000);
  picture.src = `./${m.id}.webp`;
  picture.alt = i === 0 ? 'mini DJ, a small metal DJ deck with two discs' : '';
  picture.classList.toggle('on', i === 0);
  decks.append(picture);

  const label = document.createElement('label');
  label.title = m.name;
  label.style.setProperty('--metal', m.metal);
  const input = document.createElement('input');
  input.type = 'radio';
  input.name = 'color';
  input.checked = i === 0;
  input.setAttribute('aria-label', m.name);
  input.addEventListener('change', () => {
    for (const other of decks.children) other.classList.toggle('on', other === picture);
    document.documentElement.style.setProperty('--ground', GROUND[m.id]);
    $<HTMLMetaElement>('meta[name=theme-color]').content = GROUND[m.id];
  });
  label.append(input);
  colors.append(label);
});

const form = $('#form');
if (import.meta.env.VITE_PREVIEW) {
  // A private preview can't load Tally, so it shows a stand-in that sends nothing.
  form.innerHTML = '<div class="stand-in"><b>Your email</b><input type="email" aria-label="Your email" /><button type="button">Join the waitlist</button></div>';
} else {
  const frame = document.createElement('iframe');
  frame.src = `https://tally.so/embed/${FORM}?alignLeft=1&hideTitle=1&transparentBackground=1`;
  frame.title = 'Waitlist sign-up';
  form.append(frame);
}
