"""Attack cut-in panels: the real fight sprites, enlarged pixel for pixel, inside a torn strip.
Writes public/sprites/*_cutin.png, one 400x92 frame per idle frame, stacked downwards."""
import math, os, random, sys
from PIL import Image, ImageChops as IC, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); SPRITES = os.path.join(HERE, '..', 'public', 'sprites')
W, H, FW, FH = 400, 92, 128, 96
tilt = lambda x: -(x - 200) * .035

def burst(cx, cy, c, seed):
    """Flat background with hard-edged rays bursting from behind the character."""
    r = random.Random(seed); im = Image.new('RGBA', (W, H), c[0]); d = ImageDraw.Draw(im); a = 0
    while a < 360:
        w = r.uniform(2, 7); col = c[r.choice([1, 1, 2])]; near = r.randint(34, 80)
        p = lambda ang, dist: (cx + math.cos(math.radians(ang)) * dist * 1.5, cy + math.sin(math.radians(ang)) * dist)
        d.polygon([p(a + w / 2, near), p(a, 420), p(a + w, 420)], fill=col); a += w + r.uniform(3, 10)
    return im
def masks(seed):
    r = random.Random(seed)
    def edge(y, sgn):
        x, out = -4, []
        while x < 404: out.append((x, y + tilt(x) + r.choice([0,0,1,2,3,-1]) + (sgn * r.randint(2,5) if r.random() < .2 else 0))); x += r.randint(6, 18)
        return out + [(404, y + tilt(404))]
    def fill(p): m = Image.new('L', (W, H)); ImageDraw.Draw(m).polygon(p, fill=255); return m
    a, b = edge(9, 1), edge(83, -1)
    return fill(a + b[::-1]), fill([(x, y - 3 - r.randint(0,2)) for x, y in a] + [(x, y + 3 + r.randint(0,2)) for x, y in b[::-1]])
def panel(name, colours, seed, zoom, face, at):
    """face: the point on the 128x96 sprite frame that lands on `at` in the panel."""
    sheet = Image.open(f'{SPRITES}/{name}_idle.png').convert('RGBA'); n = sheet.width // FW
    inner, outer = masks(seed); ink = IC.subtract(inner, IC.multiply(IC.offset(inner, 0, 1), IC.offset(inner, 0, -1)))
    out = Image.new('RGBA', (W, H * n)); back = burst(*at, colours, seed)
    for i in range(n):
        s = sheet.crop((i * FW, 0, i * FW + FW, FH)).resize((FW * zoom, FH * zoom), Image.NEAREST); im = back.copy()
        im.paste(s, (at[0] - face[0] * zoom, at[1] - face[1] * zoom), s)
        f = Image.new('RGBA', (W, H)); f.paste('#ffffff', (0, 0), outer); f.paste(im, (0, 0), inner); f.paste('#0b0914', (0, 0), ink)
        top = Image.new('RGBA', (W, H)); top.paste(s, (at[0] - face[0] * zoom, at[1] - face[1] * zoom), s); top.paste((0, 0, 0, 0), (0, 40, W, H)); f.alpha_composite(top) # ears and horns poke out over the tear
        out.paste(f, (0, i * H))
    return out
def both():
    return (panel('mizore', ('#2c58aa', '#3a8bd8', '#a6ecff'), 5, 2, (68, 47), (196, 59)), panel('vesper', ('#c79df2', '#dcc0fa', '#f6ecff'), 11, 2, (60, 47), (204, 61)))
if __name__ == '__main__':
    if len(sys.argv) > 1:
        p = Image.new('RGBA', (320, 182), '#0b0914')
        for im, x, y in zip(both(), (-60, 0), (0, 89)): f = im.crop((-x, 0, -x + 320, H)); p.paste(f, (0, y), f)
        p.resize((1280, 728), 0).save(sys.argv[1])
    a, b = both(); a.save(f'{SPRITES}/mizore_cutin.png'); b.save(f'{SPRITES}/vesper_cutin.png')
