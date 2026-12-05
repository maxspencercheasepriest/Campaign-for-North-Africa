"""Turn AI-generated (or hand-drawn) pictures into the exact sprite files the battle screen loads.

Image generators can't hit exact pixel sizes or lay frames out in a strip, so generate each frame as its own big picture on a
flat magenta (#FF00FF) background and let this script do the rest: remove the background, trim, shrink with hard pixels,
anchor and pack the frames into one strip, named and sized as in docs/ART-ASSETS.md.

    python tools/art/pack.py unit-tank-cw  my_frames/tank_E.png my_frames/tank_SE.png ... (8 files, in E SE S SW W NW N NE order)
    python tools/art/pack.py tile-sand     my_frames/sand.png
    python tools/art/pack.py prop-palm     palm1.png palm2.png

Writes src/client/art/<name>.png. Options: --colors 32 (limit the palette), --key ff00ff (background colour), --tolerance 60.
"""
import argparse, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# name prefix -> (frame w, frame h, how to anchor)
SIZES = {
    'tile-': (32, 24, 'tile'), 'unit-': (24, 24, 'unit'), 'fx-explosion': (24, 24, 'centre'), 'fx-muzzle': (12, 12, 'centre'),
    'fx-dust': (16, 12, 'bottom'), 'obj-flag': (12, 16, 'bottom'), 'icon-pin': (5, 5, 'centre'), 'icon-rout': (7, 9, 'bottom'),
    'prop-bush': (12, 10, 'bottom'), 'prop-rock': (14, 10, 'bottom'), 'prop-boulders': (24, 18, 'bottom'), 'prop-palm': (16, 26, 'bottom'),
    'prop-ruin': (20, 20, 'bottom'), 'prop-wire': (20, 8, 'bottom'), 'prop-tanktrap': (10, 10, 'bottom'), 'prop-sandbags': (20, 10, 'bottom'),
}


def spec_for(name):
    for k in sorted(SIZES, key=len, reverse=True):
        if name.startswith(k):
            return SIZES[k]
    sys.exit(f'Unknown asset name {name}: see docs/ART-ASSETS.md')


def remove_background(img, key, tol):
    img = img.convert('RGBA')
    px = img.load()
    kr, kg, kb = key
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, a = px[x, y]
            if abs(r - kr) + abs(g - kg) + abs(b - kb) <= tol:
                px[x, y] = (0, 0, 0, 0)
            elif r > 180 and b > 180 and g < 120:  # magenta fringe left by anti-aliasing
                px[x, y] = (0, 0, 0, 0)
    return img


def trim(img):
    box = img.getbbox()
    if not box:
        sys.exit('A frame is empty after removing the background: check --key and --tolerance.')
    return img.crop(box)


def scale_for(imgs, w, h, mode):
    # One scale for every frame of a strip, so a tank is the same size whichever way it faces.
    room_w, room_h = {'tile': (32, 24), 'unit': (22, 20)}.get(mode, (w, h))
    return min(min(room_w / i.width, room_h / i.height) for i in imgs)


def place(img, s, w, h, mode):
    img = img.resize((max(1, round(img.width * s)), max(1, round(img.height * s))), Image.NEAREST)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    if mode == 'tile':  # diamond in the bottom 16 rows, anything taller rises into the top 8
        out.paste(img, ((w - img.width) // 2, h - img.height), img)
    elif mode == 'unit':  # feet at (12, 18)
        out.paste(img, (12 - img.width // 2, min(h - img.height, 20 - img.height)), img)
    elif mode == 'bottom':
        out.paste(img, ((w - img.width) // 2, h - img.height), img)
    else:
        out.paste(img, ((w - img.width) // 2, (h - img.height) // 2), img)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('name')
    ap.add_argument('frames', nargs='+')
    ap.add_argument('--key', default='ff00ff')
    ap.add_argument('--tolerance', type=int, default=60)
    ap.add_argument('--colors', type=int, default=0)
    a = ap.parse_args()
    w, h, mode = spec_for(a.name)
    key = tuple(int(a.key[i:i + 2], 16) for i in (0, 2, 4))
    raw = [trim(remove_background(Image.open(f), key, a.tolerance)) for f in a.frames]
    scale = scale_for(raw, w, h, mode)
    frames = [place(i, scale, w, h, mode) for i in raw]
    strip = Image.new('RGBA', (w * len(frames), h), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.paste(f, (i * w, 0), f)
    if a.colors:
        alpha = strip.getchannel('A').point(lambda v: 255 if v > 127 else 0)
        strip = strip.convert('RGB').quantize(a.colors, dither=Image.Dither.NONE).convert('RGBA')
        strip.putalpha(alpha)
    dest = os.path.join(ROOT, 'src', 'client', 'art', f'{a.name}.png')
    strip.save(dest)
    print(f'Wrote {dest} ({strip.width} x {strip.height}, {len(frames)} frame{"s" if len(frames) > 1 else ""})')


if __name__ == '__main__':
    main()
