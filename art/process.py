#!/usr/bin/env python3
"""raw/*.png (1024 RGBA) -> public/assets/sprites/*.webp trimmed, downscaled; k_* -> public/assets/art/*.webp|jpg"""
import os, sys
from PIL import Image
R = os.path.dirname(os.path.abspath(__file__)); RAW = os.path.join(R, 'raw')
SP = os.path.join(R, '..', 'public', 'assets', 'sprites'); ART = os.path.join(R, '..', 'public', 'assets', 'art')
os.makedirs(SP, exist_ok=True); os.makedirs(ART, exist_ok=True)
BIG = {'hq': 384, 'fortress': 352}
for f in sorted(os.listdir(RAW)):
    n, ext = os.path.splitext(f)
    if ext != '.png': continue
    im = Image.open(os.path.join(RAW, f))
    if n.startswith('k_'):
        im = im.convert('RGB')
        for w in (1920, 960):
            o = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            o.save(os.path.join(ART, f'{n}-{w}.webp'), quality=84, method=6)
            o.save(os.path.join(ART, f'{n}-{w}.jpg'), quality=86, optimize=True, progressive=True)
        continue
    im = im.convert('RGBA')
    a = im.split()[-1].point(lambda v: 255 if v > 18 else 0)
    bb = a.getbbox()
    if not bb: print('EMPTY', n); continue
    im = im.crop(bb)
    m = BIG.get(n, 288 if not n.startswith(('u_',)) else 160)
    sc = m / max(im.size)
    if sc < 1: im = im.resize((max(1, round(im.width * sc)), max(1, round(im.height * sc))), Image.LANCZOS)
    im.save(os.path.join(SP, n + '.webp'), quality=90, method=6)
    print(n, im.size)
