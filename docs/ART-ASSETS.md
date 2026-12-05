# Art assets for the battle screen

The battle screen works today with placeholder art drawn in code. Each file below replaces one placeholder as soon as it's dropped into `src/client/art/` with that exact name. Nothing else has to change. To see new art in place, run `npm run server` and open http://127.0.0.1:47430/battle-preview.html (a demo battle the computer plays). Try `?terrain=majorcity&coast=1&road=1&fort=1` for the other terrain.

Ready-to-paste prompts for an image generator, and a script that turns its pictures into these files, are in **[ART-PROMPTS.md](ART-PROMPTS.md)**.

## Style

- **Isometric, 2:1, drawn at 4×.** Sizes below are in field units. The game stores art at 4 pixels per unit (a tile file is 128 × 96 per frame, a unit 96 × 96) and draws it smoothly, so it doesn't look blocky. `tools/art/pack.py` produces exactly that from big pictures. Files at 1× still load.
- **Light from the top left.** Shadows fall to the bottom right, as in the concept sheets.
- **Palette.** Warm sand (`#d2a66e`, `#dbb278`, `#a88052`), warm rock (`#8e7056`, `#4b3a35`), olive scrub, and stone-white buildings. Use a hard 1-pixel dark outline only where it helps a shape read.
- **Team colours.** Axis red `#c8463a`, Commonwealth blue `#3d72c4`. The game draws the team ring under each unit itself, so sprites don't need it. A small touch of team colour on the sprite (a pennant or hull marking) still helps.
- **Originality.** Everything must be drawn for this game. Don't trace or rip sprites from other games. The concept sheets are a mood board only.
- **Format.** PNG with transparency. Each animated or multi-facing asset is one **horizontal strip** of equal frames, in the order given.
- **Anchors.** Tiles: the diamond sits in the **bottom 16 pixels** of a 32 × 24 image, and the top 8 pixels are for things that stick up (ridge tops, houses). Units: the 24 × 24 frame has its **feet at (12, 18)**. Props: **bottom centre** of the image.
- **Facings.** 8 frames, in this order: **E, SE, S, SW, W, NW, N, NE** in grid directions. On screen, grid East points down and to the right, and grid North points up and to the right. Attackers start facing North (towards the enemy, up the screen), and defenders face South.

## 1. Ground tiles (32 × 32, one frame; 128 × 128 pixels at 4×)

The diamond sits in the bottom 16 units; houses, palms and rock piles may rise into the 16 above it.

| File | What it is |
|---|---|
| `tile-sand.png` | Open sand, the most common tile. A few variants would help later. |
| `tile-scrub.png` | Sand with camel-thorn scrub. |
| `tile-rough.png` | Stony, broken ground. |
| `tile-ridge.png` | Raised rock with cliff faces on its two front edges. It must tile in a line. |
| `tile-dune.png` | Wind-rippled dune. |
| `tile-wadi.png` | Dry riverbed, sunken, with pale gravel. |
| `tile-track.png` | Sand with wheel ruts. |
| `tile-town.png` | Low flat-roofed houses on sand. |
| `tile-ruins.png` | Broken walls and rubble. |
| `tile-marsh.png` | Salt flat, pale and cracked. |
| `tile-mines.png` | Sand with a warning marker. The wire and posts are separate props. |
| `tile-water.png` | Sea, **4 frames** of gentle movement. |
| `tile-rocks.png`, `tile-rockpile.png` | Variants mixed into rocky ground. |
| `tile-bush.png`, `tile-bushlarge.png` | Variants mixed into scrub. |
| `tile-wire.png`, `tile-tanktrap.png` | Variants mixed into minefields. |
| `tile-palm.png` | Sand with palms, used along the shore. |

## 2. Units (24 × 24, 8 facings: 192 × 24 strips)

| File | What it is |
|---|---|
| `unit-tank-cw.png`, `unit-tank-axis.png` | A medium tank for each side. |
| `unit-inf-cw.png`, `unit-inf-axis.png` | An infantry section of 4 or 5 men in loose order. |
| `unit-gun-cw.png`, `unit-gun-axis.png` | A towed field gun with crew, barrel along the facing. |
| `unit-at-cw.png`, `unit-at-axis.png` | A small anti-tank gun with crew. |
| `unit-wreck.png` | A burnt-out vehicle, smoking (1 frame). |

**Next round of art** (the game will need code changes to use these): one sprite per tank model so a Matilda looks different from an M13/40, matching each weapon in `src/shared/weapons.js`; infantry frames for walk (2), fire (2) and prone (1); separate sprites per nation (British, Indian, Australian, Italian, German); armoured cars and trucks.

## 3. Props (on top of the ground)

| File | Size | Frames | What it is |
|---|---|---|---|
| `prop-bush.png` | 12 × 10 | 3 | Scrub bushes |
| `prop-rock.png` | 14 × 10 | 3 | Small rocks |
| `prop-boulders.png` | 24 × 18 | 2 | Outcrop |
| `prop-palm.png` | 16 × 26 | 2 | Palm tree, by the sea |
| `prop-ruin.png` | 20 × 20 | 2 | A broken wall |
| `prop-wire.png` | 20 × 8 | 1 | Barbed wire coil |
| `prop-tanktrap.png` | 10 × 10 | 1 | Steel hedgehog |
| `prop-sandbags.png` | 20 × 10 | 1 | Sandbag wall, also drawn around dug-in squads |

## 4. Effects

| File | Size | Frames | What it is |
|---|---|---|---|
| `fx-muzzle.png` | 12 × 12 | 3 | Muzzle flash |
| `fx-explosion.png` | 24 × 24 | 6 | Hit: flash, fireball, smoke |
| `fx-dust.png` | 16 × 12 | 4 | Miss: a puff of sand |

## 5. Markers

| File | Size | What it is |
|---|---|---|
| `obj-flag-cw.png`, `obj-flag-axis.png`, `obj-flag-none.png` | 12 × 16 | Objective pennants (blue, red, white) |
| `icon-pin.png` | 5 × 5 | One pin marker |
| `icon-rout.png` | 7 × 9 | White flag over a routed squad |

## Suggested order

1. The four `unit-*-cw` and four `unit-*-axis` strips. These make the biggest difference.
2. `tile-sand`, `tile-ridge`, `tile-rough`, `tile-scrub`, then the rest of the tiles.
3. Effects.
4. Props and markers.

## Later, for the campaign map

The concept sheets also show camps, HQs, depots, airfields, ports and fortress walls. They don't appear in battles (there's no base building), but they would make good location art for the campaign map: ports (Tobruk, Bardia, Benghazi), airfields, supply dumps and fortified towns.
