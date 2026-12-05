"""Turn AI-generated (or hand-drawn) pictures into the exact sprite files the battle screen loads.

Image generators can't hit exact pixel sizes or lay frames out in a strip, so generate each frame as its own big picture on a
flat magenta (#FF00FF) background and let this script do the rest: remove the background, trim, shrink with hard pixels,
anchor and pack the frames into one strip, named and sized as in docs/ART-ASSETS.md.

    python tools/art/pack.py unit-tank-cw  my_frames/tank_E.png my_frames/tank_SE.png ... (8 files, in E SE S SW W NW N NE order)
    python tools/art/pack.py tile-sand     my_frames/sand.png
    python tools/art/pack.py prop-palm     palm1.png palm2.png

A whole sheet with the frames on a grid works too: --sheet 4x2 cuts it into 4 columns and 2 rows (read left to right, top to
bottom), and --order 7,0,1,2,3,4,5,6 says which cell is each output frame (here the sheet started at facing NE):

    python tools/art/pack.py unit-tank-cw tanks.png --sheet 4x2 --order 1,2,3,4,5,6,7,0

Writes src/client/art/<name>.png. Options: --colors 32 (limit the palette), --key ff00ff (background colour), --tolerance 60.
"""
import argparse, os, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# name prefix -> (frame w, frame h, how to anchor)
SIZES = {
    'tile-': (32, 32, 'tile'), 'unit-': (24, 24, 'unit'), 'fx-explosion': (24, 24, 'bottom'), 'fx-muzzle': (16, 8, 'left'),
    'fx-dust': (16, 12, 'bottom'), 'obj-flag': (12, 16, 'bottom'), 'icon-pin': (5, 5, 'centre'), 'icon-rout': (7, 9, 'bottom'),
    'prop-bush': (14, 12, 'bottom'), 'prop-rock': (14, 10, 'bottom'), 'prop-boulders': (24, 18, 'bottom'), 'prop-palm': (20, 32, 'bottom'),
    'prop-ruin': (20, 20, 'bottom'), 'prop-wire': (24, 12, 'bottom'), 'prop-tanktrap': (12, 12, 'bottom'), 'prop-sandbags': (22, 12, 'bottom'),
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
            elif min(r, b) - g > 35:  # magenta blended into the edge by anti-aliasing
                px[x, y] = (0, 0, 0, 0)
    return img


def unblend(img, key, k=0.85):
    # For soft effects (smoke, dust, flashes) drawn over magenta: work out how see-through each pixel is and what colour
    # it was before the magenta showed through it. Assumes the effect's blue is about k times its green (warm or grey).
    img = img.convert('RGBA')
    px = img.load()
    kr, kg, kb = key
    for y in range(img.height):
        for x in range(img.width):
            r, g, b, _ = px[x, y]
            a = 1 - max(0.0, (b - k * g)) / 255
            a = max(g / 255, min(1.0, a))  # green comes only from the effect, so it can't be less opaque than its green
            if a < 0.08:
                px[x, y] = (0, 0, 0, 0)
                continue
            f = lambda c, m: max(0, min(255, round((c - (1 - a) * m) / a)))
            px[x, y] = (f(r, kr), f(g, kg), f(b, kb), round(a * 255))
    return img


def trim(img):
    box = img.getbbox()
    if not box:
        sys.exit('A frame is empty after removing the background: check --key and --tolerance.')
    return img.crop(box)


def drop_specks(img, smallest=4):
    # Thin details (aerials, flag poles, smoke wisps) vanish when shrunk and leave floating dots: remove those.
    px = img.load()
    seen = set()
    for y in range(img.height):
        for x in range(img.width):
            if (x, y) in seen or px[x, y][3] == 0:
                continue
            comp, stack = [], [(x, y)]
            seen.add((x, y))
            while stack:
                cx, cy = stack.pop()
                comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < img.width and 0 <= ny < img.height and (nx, ny) not in seen and px[nx, ny][3]:
                        seen.add((nx, ny))
                        stack.append((nx, ny))
            if len(comp) < smallest:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return img


def largest_only(img):
    # Keeps the biggest connected shape: drops labels and stray bits that sit apart from the sprite.
    px = img.load()
    seen, best = set(), []
    for y in range(img.height):
        for x in range(img.width):
            if (x, y) in seen or px[x, y][3] == 0:
                continue
            comp, stack = [], [(x, y)]
            seen.add((x, y))
            while stack:
                cx, cy = stack.pop()
                comp.append((cx, cy))
                for nx, ny in ((cx + 1, cy), (cx - 1, cy), (cx, cy + 1), (cx, cy - 1)):
                    if 0 <= nx < img.width and 0 <= ny < img.height and (nx, ny) not in seen and px[nx, ny][3]:
                        seen.add((nx, ny))
                        stack.append((nx, ny))
            if len(comp) > len(best):
                best = comp
    out = Image.new('RGBA', img.size, (0, 0, 0, 0))
    op = out.load()
    for x, y in best:
        op[x, y] = px[x, y]
    return out


def scale_for(imgs, w, h, mode):
    # One scale for every frame of a strip, so a tank is the same size whichever way it faces.
    if mode == 'tile':  # tiles are always exactly one tile wide
        return min(32 / i.width for i in imgs)
    room_w, room_h = {'unit': (22, 20)}.get(mode, (w, h))
    return min(min(room_w / i.width, room_h / i.height) for i in imgs)


name_is_fx = [False]


def place(img, s, w, h, mode, squash=1.0, res=4):
    # Everything is stored `res` times finer than the field's units; the game smooths it when drawing.
    s *= res
    w, h = w * res, h * res
    size = (max(1, round(img.width * s)), max(1, round(img.height * s * (squash if mode == 'tile' else 1))))
    img = img.resize(size, Image.LANCZOS)
    img.putalpha(img.getchannel('A').point(lambda v: 0 if v < 20 else v))
    if mode != 'centre' and not name_is_fx[0]:
        img = drop_specks(img)
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    if mode == 'tile':  # diamond in the bottom 16 units, anything taller (houses, palms) rises into the 16 above
        out.paste(img, ((w - img.width) // 2, h - img.height), img)
    elif mode == 'unit':  # feet at (12, 18)
        out.paste(img, (12 * res - img.width // 2, min(h - img.height, 20 * res - img.height)), img)
    elif mode == 'bottom':
        out.paste(img, ((w - img.width) // 2, h - img.height), img)
    elif mode == 'left':  # muzzle flash: its base at the left middle, so it can be rotated about the gun's mouth
        out.paste(img, (0, (h - img.height) // 2), img)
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
    ap.add_argument('--sheet', default='')
    ap.add_argument('--order', default='')
    ap.add_argument('--res', type=int, default=4, help='pixels per field unit in the output (the game uses 4)')
    ap.add_argument('--squash', type=float, default=0, help='tiles: vertical scale so the diamond is exactly 2:1 (0 = work it out from the first frame)')
    ap.add_argument('--soft', action='store_true', help='effects with see-through smoke: recover soft edges instead of cutting them out')
    ap.add_argument('--crop-bottom', type=float, default=0, help='fraction of each sheet cell to cut off the bottom (labels)')
    a = ap.parse_args()
    w, h, mode = spec_for(a.name)
    name_is_fx[0] = a.name.startswith('fx-')
    key = tuple(int(a.key[i:i + 2], 16) for i in (0, 2, 4))
    pics = [Image.open(f) for f in a.frames]
    if a.sheet:
        cols, rows = (int(v) for v in a.sheet.lower().split('x'))
        sheet = pics[0]
        cw, ch = sheet.width / cols, sheet.height / rows
        pics = [sheet.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch - ch * a.crop_bottom))) for r in range(rows) for c in range(cols)]
    if a.order:
        pics = [pics[int(i)] for i in a.order.split(',')]
    raw = [unblend(p, key) if a.soft else remove_background(p, key, a.tolerance) for p in pics]
    if mode == 'tile':
        raw = [largest_only(r) for r in raw]
    raw = [trim(r) for r in raw]
    scale = scale_for(raw, w, h, mode)
    # A flat tile's diamond should be exactly twice as wide as tall; generated ones rarely are.
    squash = a.squash or (0.5 / (raw[0].height / raw[0].width) if mode == 'tile' else 1)
    frames = [place(i, scale, w, h, mode, squash, a.res) for i in raw]
    fw = w * a.res
    strip = Image.new('RGBA', (fw * len(frames), h * a.res), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.paste(f, (i * fw, 0), f)
    if a.colors:
        alpha = strip.getchannel('A').point(lambda v: 255 if v > 127 else 0)
        strip = strip.convert('RGB').quantize(a.colors, dither=Image.Dither.NONE).convert('RGBA')
        strip.putalpha(alpha)
    dest = os.path.join(ROOT, 'src', 'client', 'art', f'{a.name}.png')
    strip.save(dest)
    print(f'Wrote {dest} ({strip.width} x {strip.height}, {len(frames)} frame{"s" if len(frames) > 1 else ""})')


if __name__ == '__main__':
    main()
