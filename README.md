# Jerzyk

A spray-paint wall in the browser: three Dope Classic cans and a Dripper Ink marker on a table, a concrete wall behind them, and paint that behaves like paint. A small gift.

Live: https://jerzyk.gzowo.fun

## What it does

- Pick a can or the marker from the table and paint on the wall with one finger (or the mouse).
- Distance from the wall changes the width and density of the spray; holding still or moving slowly builds a wet film that starts to run while you are still spraying.
- The Dripper is a squeezable mop marker: squeeze harder and it floods and drips.
- The wall is saved in the browser (IndexedDB) and is still there on the next visit.
- Works on phones (portrait and landscape) and on desktop.

## How it is built

- three.js r170 (vendored in `lib/`), ES modules, no build step.
- Paint: GPU stamp accumulation into two render targets (colour and wetness/thickness), a CPU wet-film grid, and drip particles that carry volume, leave a trail and merge.
- Everything lives in `src/`: `paint.js` (engine), `scene.js` (room), `tools.js` (cans and marker), `main.js` (input and game loop), `ui.js`, `audio.js`, `store.js`.

Run locally: `python3 Niepotrzebne/devserver.py 8742` and open http://localhost:8742/.

## Credits

Code: MIT-style, do what you like. three.js is MIT.

Textures, all CC0 from [Poly Haven](https://polyhaven.com): `concrete_wall_008`, `whitewashed_brick`, `plastered_wall_04`, `ash_veneer`, `concrete_floor_worn_001`.

Sounds, all CC0 recordings from [Freesound](https://freesound.org), trimmed and levelled:

| File | Recording | Author |
|---|---|---|
| `spray-loop` | [paint in spray 02](https://freesound.org/people/lukebadluck/sounds/339121/) | lukebadluck |
| `rattle-1`, `rattle-2` | [Spray Paint Can Shaking (Normal Speed)](https://freesound.org/people/TILE_SFX/sounds/850429/) | TILE_SFX |
| `cap-off`, `cap-on` | [Aerosol Can Shake Open Spray](https://freesound.org/people/CapsLok/sounds/181266/) | CapsLok |
| `put` | [WD-40 Picking up and putting down on a small wooden table](https://freesound.org/people/Sadiquecat/sounds/738951/) | Sadiquecat |
| `marker-loop` | [sharpie_on_cardboard](https://freesound.org/people/ve6ji/sounds/253901/) | ve6ji |
| `marker-cap-off`, `marker-cap-on` | [Marker Cap On & Off](https://freesound.org/people/B.Harkins/sounds/683704/) | B.Harkins |
| `key` | [Touch-Tone Telephone Button Wooden Base](https://freesound.org/people/loganzsound/sounds/878282/) | loganzsound |
| `ok` | [padlock](https://freesound.org/people/ElvishP/sounds/662385/) | ElvishP |
| `bad` | [Locked doorknob rattle 1](https://freesound.org/people/CastIronCarousel/sounds/216871/) | CastIronCarousel |
| `shutter` | [Konica 251 Camera Shutter](https://freesound.org/people/yfjesse/sounds/579879/) | yfjesse |

The can and marker labels are drawn by `Niepotrzebne/tools/make_labels.py` after the real products; Dope and Dripper Ink are trademarks of their owners.
