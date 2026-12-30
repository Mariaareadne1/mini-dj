# mini DJ

A pocket DJ deck you can play in the browser. Mix the two loops that come with it, or your own songs.

![The mini DJ deck in silver, playing two loops](docs/mini-dj.jpg)

The deck is a product concept: 16 × 8 cm of satin metal with two platters, two speed faders, tone, cue, sync, a crossfader and ten keys. This version runs on the same 3D model as the design, so everything on it works where it would on the real thing.

## How to play

| | Deck A | Deck B |
| --- | --- | --- |
| Play | `Q` | `P` |
| Listen to one side only (cue) | `W` | `O` |
| Match speed and beat (sync) | `G` | `G` |
| Jump to a point (`Shift` saves one) | `1` `2` `3` `4` | `7` `8` `9` `0` |
| Nudge back and forward | `A` `S` | `K` `L` |
| Speed (`Shift` for fine steps) | `Z` `X` | `N` `M` |
| Tone | `E` `R` | `U` `I` |
| Crossfader | `←` | `→` |

With a mouse or fingers, drag the top of a platter to scratch and push its edge to nudge. Double-click a fader or knob to put it back in the middle. Drop a song on either half to load it. Songs are read in the browser and never uploaded.

## Design your own

`design/` is a second page where you pick one of seven shapes and a look, change single parts, play the result and share it. A design lives in the link, so there is nothing to save. The shapes are in `src/design-page/catalog.ts`, the looks in `src/design-page/looks.ts`.

## Run it

```sh
npm install
npm run dev
npm test
npm run build
```

The build uses relative paths, so `dist` can go in any folder of a site.

## How it works

- **Sound** (`src/audio`): one mixer, written sample by sample, runs in an AudioWorklet. Each deck has its own playhead, so it can slow down, stop under your hand and play backwards. The same code runs in the tests, and on the page where worklets aren't allowed.
- **The loops** (`src/audio/loops.ts`) are code, not recordings. Loop B is faster than loop A and tuned higher by the same amount. Speed and pitch move together on a record deck, so when the two are beatmatched they are also in the same key.
- **Your songs** (`src/audio/tempo.ts`): the tempo and first beat are found in the browser. It works best on dance music with a steady beat.
- **Metal** (`src/deck/scene.ts`): a small photo studio is reflected in the deck, with grooves on the platters that gather the light into a fan. Soft shadows are baked once and the moving parts cast their own.
- **The model** (`public/deck.bin`) is packed from the 3D design with `scripts/pack-model.mjs`.

## License

MIT
