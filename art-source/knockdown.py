"""Knockdown frames: the same rig as anim.py, plus whole-body rotation. Run from this folder.
Writes public/sprites/*_down.png: off the feet, mid-air, slam, bounce, lying flat."""
import math, sys
from PIL import Image, ImageDraw
import anim, draw2 as D
HIP, GROUND, FLOOR = (43, 50), 83, 63 # lying bodies overlap the paving by two pixels, so they read as on it
ROOT = dict(armF=(49, 35), armB=(37, 36), tail=(37, 48), dtail=(38, 49), braid=(34, 31), hair=(36, 20), wing=(38, 38))
def spin(x, y, c, deg):
    a = math.radians(deg); u, v = x - c[0], y - c[1]
    return c[0] + u * math.cos(a) - v * math.sin(a), c[1] + u * math.sin(a) + v * math.cos(a)
class Fall(anim.Rig):
    def m(s, x, y):
        p = s.pose; q = super().m(x, y); ox, oy = q[0] - x, q[1] - y
        t = p['turn'].get(s.grp, 0)
        if t: x, y = spin(x, y, ROOT[s.grp], t)
        x, y = x + ox - anim.OX, y + oy - anim.OY
        if x < 30: x = 30 - (30 - x) * p['flat'] if s.grp not in ('tail', 'wing', 'dtail') else x # cloth and hair settle on the floor
        x, y = spin(x, y, HIP, p['rot'])
        if p['floor']: y = min(y, FLOOR) # everything that reaches the ground lies flat on it
        return x + anim.OX, y + anim.OY
    def tube(s, p): # keep the thickness of a limb above the floor too
        q = [(*s.m(x, y), w) for x, y, w in p]; return D.Spr.__mro__[2].tube(s, [(x, min(y, FLOOR + anim.OY - w) if s.pose['floor'] else y, w) for x, y, w in q])
    def px(s, rows, x, y, pal):
        if s.skip(): return
        if len(rows) == 4 and rows[0] == 'llll': rows = ["....", "....", "llll"] # eyes shut
        for c in pal:
            m = Image.new('L', (D.W * D.S, D.H * D.S)); d = ImageDraw.Draw(m)
            for j, r in enumerate(rows):
                for i, k in enumerate(r):
                    if k == c: d.polygon([tuple(v * D.S for v in s.m(x + i + a, y + j + b)) for a, b in ((-.05,-.05),(1.05,-.05),(1.05,1.05),(-.05,1.05))], fill=255)
            s.im.paste(pal[c], (0, 0), s.fin(m))
D.Spr = Fall; anim.ns['D'].Spr = Fall
def frame(who, p, lift):
    im = anim.draw(who, {'turn': {}, 'flat': 1, 'floor': False, 'flame': None, **p}); b = im.getbbox()
    low = b[3]
    if p.get('floor'): # rest on the body, not on a stray pixel
        while sum(1 for v in im.getchannel('A').crop((0, low - 1, im.width, low)).tobytes() if v) < 20: low -= 1
    out = Image.new('RGBA', im.size); dx = max(0, 2 - b[0]) if who == 'fox' else min(0, 126 - b[2])
    out.paste(im, (dx, GROUND + 1 - lift - low)); return out
def turns(k, arm, tail): return dict(armF=arm, armB=-40 * k, tail=tail, dtail=150 * k, braid=-85 * k, hair=-50 * k, wing=112 * k)
POSES = [
 (dict(rot=-28, turn=turns(.2, -25, 24), fF=(5,-3), fB=(1,-1), tail=(3,2), flat=.9), 5),
 (dict(rot=-62, turn=turns(.6, -40, 80), fF=(9,-6), fB=(4,-2), flat=.6), 9),
 (dict(b=(-5,0), head=(5,0), rot=-92, turn=turns(1, -10, 130), fF=(6,-6), fB=(3,-2), flat=.25, floor=True), 0),
 (dict(b=(-4,0), head=(4,0), rot=-87, turn=turns(.95, 40, 175), fF=(-2,-3), fB=(1,-1), flat=.3, floor=True), 4),
 (dict(b=(-6,0), head=(5,0), rot=-90, turn=turns(1, 92, 236), fF=(-11,0), fB=(-1,0), flat=.2, floor=True), 0)]
if __name__ == '__main__':
    prev = Image.new('RGBA', (640, 192), '#4a5a9a')
    for r, (who, name) in enumerate((('fox', 'mizore'), ('devil', 'vesper'))):
        sh = Image.new('RGBA', (640, 96))
        for i, (p, lift) in enumerate(POSES): sh.paste(frame(who, p, lift), (128 * i, 0))
        sh.save(f'../public/sprites/{name}_down.png'); prev.alpha_composite(sh, (0, 96 * r))
    if len(sys.argv) > 1: prev.resize((1920, 576), 0).save(sys.argv[1])
