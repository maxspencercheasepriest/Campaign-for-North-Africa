# Prompts for making the battle art with an image generator

Image generators can't reliably hit exact pixel sizes, lay frames out in a strip, or leave a truly transparent background. So:

1. **Ask for one frame per image**, big, on a flat magenta background.
2. Run `tools/art/pack.py`, which removes the magenta, trims, shrinks with hard pixels, anchors and packs the frames into the exact file the game loads (see the bottom of this page).

Asking for all 8 facings in one image does work as a reference, but the frames come out at different scales and in different poses. Use it to pick a design, then make each facing on its own.

## Paste this first (style block)

Start every chat with this, then send the item prompts one at a time in the same chat so the style stays consistent:

> I'm making sprites for an original 1990s-style isometric WW2 desert strategy game, set in North Africa in 1940–42. Style: crisp pixel art, 2:1 isometric (dimetric) view from above at about 30°, hard pixel edges, no anti-aliasing, no blur, no text, no UI, no ground shadow unless I ask, a 1-pixel dark brown outline only where it helps the shape read. Light comes from the top left. Palette: warm sun-bleached desert, sand #d2a66e #dbb278 #a88052, rock #8e7056 #4b3a35, olive scrub #7f8a46, stone white #ecdcbc, about 24 colours in total. Every image must be one single object, centred, filling about 70% of the frame, on a perfectly flat solid magenta #FF00FF background with nothing else in it. Keep the same scale, camera angle, outline weight and palette in every image I ask for. Original designs only: don't copy any existing game's sprites.

## Which way is which

The game names facings by grid direction. Use the screen direction in your prompt:

| Frame | Grid name | On screen the front points… |
|---|---|---|
| 1 | E | down and to the right |
| 2 | SE | straight down (towards the viewer) |
| 3 | S | down and to the left |
| 4 | SW | left |
| 5 | W | up and to the left |
| 6 | NW | straight up (away from the viewer) |
| 7 | N | up and to the right |
| 8 | NE | right |

## 1. Units (the most important: 8 files × 8 facings)

For each unit, send the prompt once with `[DIRECTION]` replaced by each row of the table above, in order. Save the images as `E.png`, `SE.png` … `NE.png`.

**`unit-tank-cw`: Commonwealth tank**
> A British cruiser tank of 1941, angular riveted hull, small turret with a short 2-pounder gun, desert sand paint with a faint green-grey disruptive pattern, a small blue pennant on the aerial. Isometric view, the tank's front and gun pointing [DIRECTION]. Whole tank visible, nothing cropped.

**`unit-tank-axis`: Axis tank**
> An Italian/German medium tank of 1941, boxy hull with side skirts and road wheels, turret with a medium gun, dusty grey-yellow desert paint, a small red pennant on the aerial. Isometric view, the tank's front and gun pointing [DIRECTION]. Whole tank visible, nothing cropped.

**`unit-inf-cw`: Commonwealth infantry section**
> A small group of 5 British infantrymen in khaki drill shirts and shorts, round steel helmets, rifles, one with a light machine gun, standing in loose order and advancing [DIRECTION]. Isometric view, the whole group fits in a square.

**`unit-inf-axis`: Axis infantry section**
> A small group of 5 Axis infantrymen in grey-green and tan tropical uniforms, sun helmets and steel helmets, rifles, one with a machine gun, in loose order advancing [DIRECTION]. Isometric view, the whole group fits in a square.

**`unit-gun-cw`: Commonwealth field gun**
> A British 25-pounder field gun with a round firing platform, gun shield, two wheels and a crew of 2 kneeling beside it, sand-coloured paint, barrel pointing [DIRECTION]. Isometric view.

**`unit-gun-axis`: Axis field gun**
> An Italian 75 mm field gun with spoked wheels, gun shield and split trail, crew of 2 beside it, grey-green paint, barrel pointing [DIRECTION]. Isometric view.

**`unit-at-cw`: Commonwealth anti-tank gun**
> A small British 2-pounder anti-tank gun on a low three-legged mount with a small shield, one crewman crouched behind it, sand paint, barrel pointing [DIRECTION]. Isometric view, smaller than a field gun.

**`unit-at-axis`: Axis anti-tank gun**
> A small Italian 47 mm anti-tank gun with two small wheels and a low shield, one crewman crouched behind it, grey-green paint, barrel pointing [DIRECTION]. Isometric view, smaller than a field gun.

**`unit-wreck`** (one frame)
> A burnt-out, blackened tank hulk with its turret knocked askew and a thin column of grey smoke rising, isometric view.

## 2. Ground tiles (one frame each)

Shared wording for every tile, put first:
> One isometric ground tile: a flat diamond exactly twice as wide as it is tall, seen from above at the standard 2:1 isometric angle, filling the image width. Its edges must tile seamlessly with copies of itself. Nothing outside the diamond except the magenta background.

Then add one of:
- **`tile-sand`**: Plain wind-smoothed desert sand with subtle speckles and a few tiny pebbles.
- **`tile-scrub`**: Sand with 3–4 small clumps of dry camel-thorn scrub.
- **`tile-rough`**: Stony, broken ground with many small grey-brown rocks.
- **`tile-ridge`**: A raised block of layered sandstone. The diamond top is sand, and the two front faces are cliff walls with horizontal rock strata, the right face in shadow. It must join neighbouring ridge tiles into a continuous line.
- **`tile-dune`**: A low sand dune with curved wind ripples.
- **`tile-wadi`**: A dry, sunken riverbed with pale gravel and cracked mud in the middle.
- **`tile-track`**: Sand with two faint wheel ruts crossing the tile diagonally.
- **`tile-town`**: Two small whitewashed flat-roofed North African houses with dark doorways, standing on sand.
- **`tile-ruins`**: Broken stone walls and rubble on sand.
- **`tile-marsh`**: A pale, cracked salt flat.
- **`tile-mines`**: Plain sand with a small red-and-white warning flag on a stake in one corner.
- **`tile-water`**: Clear blue-green Mediterranean water with small white wave glints. Ask for 4 versions with the glints in slightly different places, for animation.

## 3. Props (on top of the ground)

Shared wording: *"A single small isometric prop standing on nothing, front-lit from the top left."* Then:
- **`prop-bush`** (3 variants): a clump of dry desert scrub.
- **`prop-rock`** (3 variants): a few small sandstone rocks.
- **`prop-boulders`** (2 variants): a cluster of large weathered sandstone boulders.
- **`prop-palm`** (2 variants, leaning left and right): a single date palm.
- **`prop-ruin`** (2 variants): a broken section of stone wall with an empty window.
- **`prop-wire`**: a coil of barbed wire on short stakes.
- **`prop-tanktrap`**: a steel anti-tank hedgehog made of three crossed girders.
- **`prop-sandbags`**: a low curved wall of sandbags, two rows high.

## 4. Effects

Shared wording: *"A pixel-art effect frame for a game, no background object."*
- **`fx-explosion`** (6 frames): ask for *"a shell explosion in 6 stages: 1 small white flash, 2 bright yellow fireball, 3 bigger orange fireball, 4 fireball breaking into smoke, 5 dark grey smoke cloud, 6 thin fading smoke"*, one image per stage.
- **`fx-muzzle`** (3 frames): *"a gun muzzle flash: 1 bright white-yellow, 2 yellow-orange star, 3 small fading orange"*.
- **`fx-dust`** (4 frames): *"a puff of sand kicked up by a near miss, from small to large and fading"*.

## 5. Markers

- **`obj-flag-cw`, `obj-flag-axis`, `obj-flag-none`**: *"A small pennant on a thin pole: plain blue / plain red / plain white, no symbols."*
- **`icon-pin`**: *"A tiny red square marker with a dark outline."*
- **`icon-rout`**: *"A tiny white flag on a stick."*

## Packing the images into game files

You need Python with Pillow (`pip install pillow`). From the repository folder:

```bash
# Units: 8 images, in the order E SE S SW W NW N NE
python tools/art/pack.py unit-tank-cw tank/E.png tank/SE.png tank/S.png tank/SW.png tank/W.png tank/NW.png tank/N.png tank/NE.png --colors 32
# Tiles, props, effects: one image per frame, in order
python tools/art/pack.py tile-sand sand.png
python tools/art/pack.py fx-explosion boom1.png boom2.png boom3.png boom4.png boom5.png boom6.png
```

It writes `src/client/art/<name>.png`. Then run `npm run server` and open http://127.0.0.1:47430/battle-preview.html to see it in place.

### Lessons from the first batch (December 2026)

- **A 4 × 2 sheet of the 8 facings works well** for tanks and guns, as long as every cell holds one object. Pack it with `--sheet 4x2`. If the sheet starts with the unit facing right (NE) instead of down-right (E), add `--order 1,2,3,4,5,6,7,0`.
- **Infantry needs drawing for its tiny size.** A section in a 24 × 24 frame is 4 or 5 men about 8 pixels tall, and detailed soldiers turn into brown blobs when shrunk that far. Ask for *"a section of 4 soldiers, drawn as tiny chunky pixel figures about 8 pixels tall, simple silhouettes, readable at very small size"*, one image per facing, with the whole section in it.
- **Keep the background a pure magenta that no colour in the sprite is close to.** Pink skin, red uniforms and translucent smoke near magenta get cut out or tinted purple.
- **Thin things disappear.** Aerials, flagpoles and smoke wisps vanish at 24 pixels (the packer removes the leftover specks), so don't rely on them to show the side. The team ring does that.

## Fixing common problems

| Problem | Fix |
|---|---|
| The background isn't flat magenta (gradient, floor, shadow, checkerboard pretending to be transparency) | Say again: *"perfectly flat solid #FF00FF background, no floor, no shadow, no gradient"*. If it's still a little off, raise `--tolerance` to 90. |
| Pink fringe left round the edges | The script removes most of it. If some remains, ask for *"no anti-aliasing, hard pixel edges"*, or use `--colors 32`. |
| The wrong angle (side view, top-down, or a 45° diamond) | *"standard 2:1 isometric, the ground plane is a diamond twice as wide as tall, camera about 30° above the horizon"*. Show it a frame you liked and say *"exactly this angle"*. |
| Each facing looks like a different tank | Keep every facing in the same chat. Upload the first good frame and say *"the same tank, same colours and size, only rotated so the front points [DIRECTION]"*. |
| It faces the wrong way | Check against the table above. Generators often mirror, so if one is wrong, ask for its opposite and flip it. |
| Too much detail, mush when shrunk | Ask for *"chunky, readable pixel art, big simple shapes, as if drawn for a 24-pixel sprite"*. |
| Text, labels or a grid of variants in the image | *"one object only, no text, no labels, no grid, no frame"*. |
| Tiles show seams when placed side by side | *"seamless edges, the same sand colour and texture on all four edges"*. Ridges need to match only along their long edges. |

The packer shrinks all the frames of one file by the same amount, so a unit stays the same size whichever way it faces, as long as the generator drew them at the same scale. Different camera angles do, so fix those at the generation step.
