#!/usr/bin/env python3
"""Overlay house.json walls, windows, doors, and stairs on top of plan.png for alignment verification."""
import json, math, sys
from PIL import Image, ImageDraw

def main():
    house_path = sys.argv[1] if len(sys.argv) > 1 else 'house.json'
    plan_path = sys.argv[2] if len(sys.argv) > 2 else 'plan.png'
    out_path = sys.argv[3] if len(sys.argv) > 3 else 'overlay_check.png'
    scale = float(sys.argv[4]) if len(sys.argv) > 4 else (430.0 / 5.68)
    with open(house_path) as f:
        house = json.load(f)
    im = Image.open(plan_path).convert('RGBA')
    overlay = Image.new('RGBA', im.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    origins = {'ground': (64.0, 307.0), 'first': (585.0, 308.0)}
    to_px = lambda fl, x, z: (origins[fl][0] + x * scale, origins[fl][1] + z * scale)
    for w in house['walls']:
        fl = w['floor']
        sx, sz = w['start']; ex, ez = w['end']
        dx, dz = ex - sx, ez - sz
        L = math.hypot(dx, dz)
        if L < 1e-6: continue
        ux, uz = dx / L, dz / L
        ops = sorted(w.get('openings', []), key=lambda o: o['offset'])
        cur = 0.0
        lw = max(3, int(round(w['thickness'] * scale * 0.45)))
        for op in ops:
            o0, o1 = op['offset'], op['offset'] + op['width']
            if o0 > cur + 1e-3:
                draw.line([to_px(fl, sx+ux*cur, sz+uz*cur), to_px(fl, sx+ux*o0, sz+uz*o0)], fill=(235,40,40,220), width=lw)
            col = (0,190,255,240) if op['type'] == 'window' else (0,210,90,240)
            draw.line([to_px(fl, sx+ux*o0, sz+uz*o0), to_px(fl, sx+ux*o1, sz+uz*o1)], fill=col, width=max(4, lw))
            cur = o1
        if L > cur + 1e-3:
            draw.line([to_px(fl, sx+ux*cur, sz+uz*cur), to_px(fl, ex, ez)], fill=(235,40,40,220), width=lw)
    Image.alpha_composite(im, overlay).convert('RGB').save(out_path)
    print('Saved', out_path)

if __name__ == '__main__':
    main()