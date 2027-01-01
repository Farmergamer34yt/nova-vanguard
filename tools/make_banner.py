#!/usr/bin/env python3
"""Rebuilds docs/assets/hero_banner.png and the 6-mode strip from docs/assets/shots. Needs Pillow."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter
D = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'docs/assets')
W, H, SK = 1600, 560, 90
def font(px):
    for f in ('/System/Library/Fonts/Menlo.ttc', '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'):
        if os.path.exists(f): return ImageFont.truetype(f, px)
    return ImageFont.load_default()
modes = [('orbital', '#ff3355', .40), ('rover', '#00ffdd', .62), ('labyrinth', '#ffe038', .42), ('subterra', '#ff7a1a', .62), ('drift', '#ff44ee', .62), ('crossing', '#44ff99', .55)]
im = Image.new('RGB', (W, H), '#05060f'); sw = (W + SK) / 6
for i, (n, col, cy) in enumerate(modes):
    s = Image.open(f'{D}/shots/{n}.png').convert('RGB'); k = (sw + SK) / s.width * 1.12; s = s.resize((int(s.width*k), int(s.height*k)), Image.LANCZOS)
    y = max(0, min(s.height - H, int(s.height*cy - H/2))); x = (s.width - int(sw + SK)) // 2; s = s.crop((x, y, x + int(sw + SK), y + H))
    m = Image.new('L', s.size, 0); ImageDraw.Draw(m).polygon([(SK, 0), (s.width, 0), (s.width - SK, H), (0, H)], fill=255); im.paste(s, (int(i*sw - SK), 0), m)
    ImageDraw.Draw(im).line([(i*sw, 0), (i*sw - SK, H)], fill=col, width=6)
sh = Image.new('L', (W, H), 0); d = ImageDraw.Draw(sh)
for y in range(H): d.line([(0, y), (W, y)], fill=int(max(0, (y - H*.38) / (H*.62)) ** .8 * 248))
im.paste(Image.new('RGB', (W, H), '#05060f'), (0, 0), sh)
g = Image.new('RGBA', (W, H)); d = ImageDraw.Draw(g); d.text((60, H - 196), 'NOVA VANGUARD', font=font(112), fill='#ff44ee'); g = g.filter(ImageFilter.GaussianBlur(14)); im.paste(g, (0, 0), g)
d = ImageDraw.Draw(im); d.text((60, H - 196), 'NOVA VANGUARD', font=font(112), fill='#ffffff'); d.text((66, H - 68), 'SIX ARCADE GAMES.  ONE WAR FOR TOMORROW.', font=font(30), fill='#ffd447')
im.quantize(256, dither=Image.FLOYDSTEINBERG).save(f'{D}/hero_banner.png', optimize=True)
