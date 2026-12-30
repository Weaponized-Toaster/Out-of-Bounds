"""Every texture, painted from maths. All sizes are in 256ths of a block, so SIZE is free to change."""
import json, math
from concurrent.futures import ThreadPoolExecutor
import numpy as np
import logo
from PIL import Image, ImageDraw, ImageFilter

SIZE = 512          # pixels per block face: 256, 512 or 1024
WET = 15            # must match WET_LEVELS in layout.js
POOL = 3            # what can stand at each corner of a block: nothing, puddles, fluid
SKIRT = ((0, 48, 20), (48, 56, 13), (56, 64, 8))     # skirting steps: (bottom, top, depth)
# name: (diffuser colour, glow, light colour, light level). Never red in Level 0: that is for the Red Rooms.
TINTS = {"warm": ((255, 249, 226), .62, "#FFF0C8", 14), "cool": ((236, 244, 255), .62, "#D6E6FF", 14),
         "green": ((232, 250, 206), .56, "#CDF2A6", 13)}

FLUID = (24, 21, 14) # whatever it is that stands in the Blackout Zones

N = SIZE
rng = np.random.default_rng(41)
Y, X = (np.mgrid[0:N, 0:N] + .5) * 256 / N
FREQ = np.hypot(np.fft.fftfreq(N) * N, (np.fft.fftfreq(N) * N)[:, None])
FX, FY = np.abs(np.fft.fftfreq(N) * N), np.abs(np.fft.fftfreq(N) * N)[:, None]
names, jobs = [], []

def grain(lo, hi, mask=True):
    """Tileable noise, unit variance. lo-hi = features per block: low is blotchy, high is fine."""
    s = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * ((FREQ >= lo) & (FREQ <= hi) & mask)).real
    return s / s.std()
def flat(rgb): return np.ones((N, N, 3)) * np.array(rgb, float)
def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def tint(colour, mask, amount): return colour * (1 - mask[..., None] * np.array(amount))
def drawn(paint, blur=0):
    """A 0-1 mask drawn with PIL at double size. paint(draw, k): k = pixels per unit."""
    im = Image.new("L", (N * 2, N * 2)); paint(ImageDraw.Draw(im), N * 2 / 256)
    if blur: im = im.filter(ImageFilter.GaussianBlur(blur * N * 2 / 256))
    return np.asarray(im.resize((N, N), Image.LANCZOS)) / 255

def save(name, colour, height, rough, emissive=0.0, metal=0, half=False):
    """height: -1 to 1, or the name of a material whose height map to share. rough, emissive: 0 to 1. half: at half size, for sets of many."""
    names.append(name)
    def write():
        def img(a):
            im = Image.fromarray(np.clip(a + .5, 0, 255).astype("uint8")); return im.resize((N // 2, N // 2), Image.BOX) if half else im
        img(colour).save(OUT / f"{name}.png")
        shared = isinstance(height, str)
        if not shared: img(127 + 127 * height * np.ones((N, N))).save(OUT / f"{name}_height.png")
        if np.ndim(rough) == 0 and np.ndim(emissive) == 0:       # uniform: no image needed
            mer = [round(255 * metal), round(255 * emissive), round(255 * rough)]
        else:
            m = np.zeros((N, N, 3)); m[..., 1] = 255 * emissive; m[..., 2] = 255 * np.clip(rough, 0, 1)
            img(m).save(OUT / f"{name}_mer.png"); mer = f"{name}_mer"
        (OUT / f"{name}.texture_set.json").write_text(json.dumps({"format_version": "1.16.100", "minecraft:texture_set": {
            "color": name, "heightmap": f"{height if shared else name}_height", "metalness_emissive_roughness": mer}}, indent=2) + "\n")
    jobs.append(write)

def streaks(blocks, count, reach):
    """Water runs starting at the ceiling, `blocks` tall. Returns one mask per block, top to bottom."""
    y = np.concatenate([Y + 256 * b for b in range(blocks)]); x = np.tile(X, (blocks, 1)); m = np.zeros_like(x)
    for _ in range(count):
        x0, w, length = rng.uniform(62, 194), rng.uniform(4, 15), rng.uniform(.45, 1) * reach * 256
        wobble = 3 * np.sin(y / rng.uniform(30, 60) + rng.uniform(0, 6)) + 1.2 * np.sin(y / 11 + rng.uniform(0, 6))
        m += rng.uniform(.35, .8) * np.exp(-((x - x0 + wobble) / w) ** 2) * smooth(length, length * .55, y)
    m += .55 * np.exp(-((x - 128) / 52) ** 2) * smooth(reach * 256 * .62, 0, y)
    m = np.clip(m, 0, 1) * smooth(4, 34, x) * smooth(252, 222, x)       # clean sides: neighbours may be dry
    return np.split(m, blocks)

def walls():
    fibre, blotch = grain(70, 250), grain(2, 6)
    u = X % 64; k = np.abs(u - 32)
    chevron = smooth(3.2, 1.9, np.abs((Y + k * .8) % 32 - 16)) * smooth(21, 18.5, k)
    stripe = smooth(4.3, 2.9, np.minimum(u, 64 - u))
    seam = smooth(1.3, .4, X)
    weave = np.sin(2 * np.pi * (X + Y) / 4) * np.sin(2 * np.pi * (X - Y) / 4)       # fine emboss in the print
    side = smooth(0, 70, X) * smooth(256, 186, X) * smooth(0, 70, Y) * smooth(256, 186, Y)

    c = flat((201, 181, 101)) + (1.6 * fibre + 1.5 * blotch)[..., None]
    c -= chevron[..., None] * (17, 17, 15) + stripe[..., None] * (10, 10, 10) + seam[..., None] * 14
    h = .16 * chevron * (1 + .12 * weave) + .08 * stripe + .03 * fibre - .3 * seam
    r = .78 - .16 * chevron - .06 * stripe + .02 * blotch
    save("wall_a", c, h, r)
    for n, (amount, level) in {"b": (.005, -.006), "c": (.006, .007)}.items():      # unevenly aged
        save(f"wall_{n}", c * (1 + side * (amount * grain(1, 3) - level))[..., None], h, r)
    bubbles = smooth(.7, 2.0, grain(3, 9)) * side                                   # paper lifting off the glue
    save("wall_bubble", c * (1 + .02 * bubbles[..., None]), h + .55 * bubbles, r - .05 * bubbles)

    frame = drawn(lambda d, k: d.rectangle([72*k, 56*k, 184*k, 206*k], fill=255), 1.6)    # a picture hung here once
    nail = drawn(lambda d, k: d.ellipse([126*k, 40*k, 130*k, 44*k], fill=255), .4)
    save("wall_ghost", tint(c * (1 + .055 * frame - .03 * side * (1 - frame))[..., None], nail, (.6, .6, .55)), h - .8 * nail, r)

    def scratches(d, k):
        for _ in range(16):
            x, y, a, l = rng.uniform(40, 216), rng.uniform(60, 210), rng.normal(0, .25), rng.uniform(8, 60)
            d.line([(x*k, y*k), ((x + l*math.cos(a))*k, (y + l*math.sin(a))*k)], fill=int(rng.uniform(70, 230)), width=int(rng.uniform(.6, 2.2)*k))
    scuff = drawn(scratches, .5)
    save("wall_scuff", tint(c, scuff, (.20, .21, .20)), h - .12 * scuff, r + .1 * scuff)

    def crack_path(d, k):
        def walk(x, y, a, steps, w):
            for s in range(steps):
                nx, ny = x + 5 * math.cos(a), y + 5 * math.sin(a)
                d.line([(x*k, y*k), (nx*k, ny*k)], fill=255, width=max(1, round(w * k * (1 - .7 * s / steps))))
                x, y, a = nx, ny, a + rng.normal(0, .38) + (math.pi / 2 - a) * .06
                if rng.random() < .1 and w > .7: walk(x, y, a + rng.choice([-1, 1]) * .8, steps // 3, w * .6)
        walk(118, 0, math.pi / 2, 38, 1.3)
    crack = drawn(crack_path, .12)
    save("wall_crack", tint(c, crack, (.5, .5, .48)), h - .7 * crack, r + .1 * crack)

    def stained(colour, m):
        edge = np.clip(m * (1 - m) * 4, 0, 1)                    # dried tide line is darker than the middle
        return tint(tint(colour, m, (.08, .145, .24)), edge, (.035, .05, .07))
    for n, m in enumerate([streaks(1, 5, .92)[0], *streaks(3, 6, 2.8)]):
        save(f"wall_stain{n}", stained(c, m), h + .05 * m * grain(4, 14), r - .10 * m)

    up = 256 - Y; top = SKIRT[-1][1]
    grime = smooth(26, 0, up - top) * (up >= top)
    save("base_a", c - (grime * (5 + blotch))[..., None], h, r)
    # The way out, in the moments when it fails: strips of it jump sideways, smear, or are not there. The paper repeats
    # every block, so a strip that has moved still joins up with the wall next to it.
    broken = np.random.default_rng(11)          # its own dice: the other textures stay as they are
    for n in (1, 2, 3):
        parts = [a.copy() for a in (c, c - (grime * (5 + blotch))[..., None], h, r)]; y = int(broken.uniform(0, 30))
        while y < 250:
            tall = int(broken.choice([6, 10, 18, 30, 44])); rows = slice(y * N // 256, min(y + tall, 256) * N // 256); kind = broken.random()
            shift, tone = int(broken.choice([-1, 1]) * broken.uniform(12, 52) * N / 256), broken.choice([.82, .9, .95, 1.05, 1.09])
            col = np.arange(N)
            if kind < .3: col = (col // (N // 8)) * (N // 8) + N // 23                             # smeared into blocks
            elif kind < .65: col = col // 4                                                        # stretched
            for a in parts: a[rows] = np.roll(a[rows], shift, 1)[:, col]
            for a in parts[:2]: a[rows] *= tone
            if kind > .84:                                                                         # the edge of a strip, open on nothing
                edge = slice(rows.start, rows.start + max(1, N // 128))
                for a in parts[:2]: a[edge] *= .2
            y += tall + int(broken.choice([4, 12, 26, 48]))
        save(f"glitch{n}", parts[0], parts[2], parts[3]); save(f"glitch_base{n}", parts[1], parts[2], parts[3])
    sliver = Image.fromarray(np.clip(c, 0, 255).astype("uint8")).resize((128, 128), Image.BOX)
    (OUT.parent / "particle").mkdir(exist_ok=True); sliver.save(OUT.parent / "particle/backrooms_sliver.png")
    save("base_b", tint(c - (grime * (6 + 1.5 * grain(3, 9)))[..., None], scuff, (.07, .08, .07)), h, r)
    line = 118 + 7 * np.sin(2 * np.pi * X / 256) + 4 * np.sin(2 * np.pi * X * 3 / 256 + 1)     # damp rising
    soak = smooth(line, line - 14, up)
    save("base_tide", tint(tint(c - (grime * 5)[..., None], soak, (.03, .05, .085)), np.exp(-((up - line) / 4) ** 2), (.02, .03, .04)), h, r - .14 * soak)

    # The Manila Room: the same old yellow paper, but an ornate damask, inside and out. After the one photo of it.
    leaf, veins = damask()
    print_ = np.clip(leaf - .75 * veins, 0, 1)
    save("manila_wall", tint(flat((204, 187, 112)) + (1.6 * fibre + 1.5 * blotch)[..., None], print_, (.20, .205, .33)),
         .20 * print_ * (1 + .15 * weave) + .03 * fibre, .80 - .24 * print_ + .02 * blotch)

    # Arches: pale yellowish-beige, no print, just faint combed plaster.
    comb = grain(30, 120, FX > 24)
    p = flat((213, 200, 160)) + (1.5 * comb + 1.4 * blotch + .8 * fibre)[..., None]
    ph, pr = .10 * comb + .02 * fibre, .86 + .02 * blotch
    save("pale_a", p, ph, pr)
    save("pale_b", p * (1 + side * (.005 * grain(1, 3) - .005))[..., None], ph, pr)
    save("pale_stain", stained(p, streaks(1, 4, .9)[0]), ph, pr - .08)
    save("pale_base", p - (grime * 5)[..., None], ph, pr)
    return blotch

def damask():
    """Ornate wallpaper: leafy bands crossing in tall diamonds, with a flower in each. Two across a block, every other one half a drop lower."""
    def leaf_at(d, k, x, y, angle, length, width, fill=255):
        """A pointed leaf growing from (x, y). angle: degrees, 0 = straight up, positive = to the right."""
        a = math.radians(angle); ux, uy = math.sin(a), -math.cos(a); pts = []
        for side in (1, -1):
            row = [(t / 14, side * width / 2 * math.sin(math.pi * (t / 14) ** .8) ** .9) for t in range(15)]
            for t, w in (row if side == 1 else row[::-1]):
                bend = .12 * length * math.sin(math.pi * t) * (1 if 0 < angle < 180 else -1 if angle < 0 else 0)
                pts.append(((x + ux * length * t - uy * (w + bend)) * k, (y + uy * length * t + ux * (w + bend)) * k))
        d.polygon(pts, fill=fill)
    def petal(d, k, x, y, angle, length, width, fill):
        a = math.radians(angle); ux, uy = math.sin(a), -math.cos(a); half = [(t / 20, width / 2 * math.sin(math.pi * (t / 20) ** 1.25) ** .75) for t in range(21)]
        d.polygon([((x + ux * length * t - uy * w) * k, (y + uy * length * t + ux * w) * k) for t, w in half + [(t, -w) for t, w in half[::-1]]], fill=fill)
    def dot(d, k, x, y, r): d.ellipse([(x - r) * k, (y - r) * k, (x + r) * k, (y + r) * k], fill=255)
    def curl(d, k, x, y, r, side, turns=1.35):
        for n in range(60):
            t = n / 59; a = -math.pi / 2 + side * 2 * math.pi * turns * t; q = r * (1 - .82 * t)
            dot(d, k, x + q * math.cos(a), y + q * math.sin(a) + r, 2.5 * (1 - .35 * t))
    centres = [(64 * a, 128 * b) for a in range(-1, 6) for b in range(-1, 4) if (a + b) % 2 == 0]
    band = lambda y: 32 * (1 + math.cos(math.pi * y / 128))
    def paint(d, k):
        for cx, cy in centres:
            for s in (1, -1):
                for n in range(129):                                    # the bands, swelling and thinning
                    y = -128 + 2 * n; dot(d, k, cx + s * band(y), cy + y, 2.1 + 1.5 * abs(math.sin(math.pi * y / 64)))
                for y, out in ((-92, 1), (-66, -1), (-40, 1), (40, 1), (66, -1), (92, 1)):
                    leaf_at(d, k, cx + s * band(y), cy + y, s * (52 if out > 0 else -38) * (1 if y < 0 else 2.4), 21, 10)
                curl(d, k, cx + s * 15, cy + 27, 10, s); leaf_at(d, k, cx + s * 3, cy + 62, s * 48, 24, 10)
            # The flower: round overlapping petals, each cut out of the ones behind it.
            for angle, length, width, y in ((78, 37, 19, 20), (47, 44, 22, 17), (20, 52, 22, 14), (0, 62, 27, 12)):
                for s in ((1, -1) if angle else (1,)):
                    petal(d, k, cx, cy + y, s * angle, length + 2.5, width + 5, 0); petal(d, k, cx, cy + y, s * angle, length, width, 255)
            petal(d, k, cx, cy - 2, 0, 30, 11, 0); petal(d, k, cx, cy - 6, 0, 21, 5, 255)
            leaf_at(d, k, cx, cy + 24, 180, 50, 14)
            d.ellipse([(cx - 11) * k, (cy + 12) * k, (cx + 11) * k, (cy + 26) * k], fill=0); d.ellipse([(cx - 9) * k, (cy + 14) * k, (cx + 9) * k, (cy + 24) * k], fill=255)
            dot(d, k, cx, cy - 58, 3); dot(d, k, cx, cy - 67, 2); dot(d, k, cx, cy + 80, 3); dot(d, k, cx, cy - 128, 8)
    def lines(d, k):
        for cx, cy in centres:
            d.ellipse([(cx - 3.5) * k, (cy - 131.5) * k, (cx + 3.5) * k, (cy - 124.5) * k], fill=255)
    return drawn(paint, .35), drawn(lines, .3)

def wood(blotch):
    """Old satin paint over wood: the skirting board, and plain for door frames."""
    lines = grain(1, 180, (FX < 5) & (FY > 12))
    c = flat((184, 166, 108)) + (1.6 * lines + 1.2 * blotch + .5 * grain(80, 250))[..., None]
    up = 256 - Y; scuffs = smooth(12, 0, up); h = .4 + .03 * lines
    for _, top, _ in SKIRT: h = h - .5 * smooth(top - 6, top, up) * (up < top)          # rounded edges
    save("skirting", c - (scuffs * (11 + 2 * blotch))[..., None], h, .42 + .03 * blotch + .2 * scuffs)
    save("paint", c, .4 + .03 * lines, .42 + .03 * blotch); save("paint_up", c.swapaxes(0, 1), .4 + .03 * lines.T, .42 + .03 * blotch.T)

def carpet():
    """Berber: a tight bed of loops, each twisted from a few strands."""
    K = 48
    jitter, shade, turn = rng.random((K, K, 2)), rng.normal(size=(K, K)), rng.uniform(0, np.pi, (K, K))
    gx, gy = X / 256 * K, Y / 256 * K
    best = np.full((N, N), 9.); tone = np.zeros((N, N)); strand = np.zeros((N, N))
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            ix, iy = np.floor(gx).astype(int) + ox, np.floor(gy).astype(int) + oy
            a, b = iy % K, ix % K
            dx, dy = gx - ix - .2 - .6 * jitter[a, b, 0], gy - iy - .2 - .6 * jitter[a, b, 1]
            d = np.hypot(dx, dy); near = d < best
            best = np.where(near, d, best); tone = np.where(near, shade[a, b], tone)
            strand = np.where(near, np.sin(2 * np.pi * 2.6 * (dx * np.cos(turn[a, b]) + dy * np.sin(turn[a, b]))), strand)
    loop = np.clip(1 - best / .85, 0, 1) ** .6
    fuzz = grain(110, 256)
    c = flat((151, 132, 104)) * (.73 + .36 * loop + .035 * tone + .035 * strand * loop + .025 * fuzz)[..., None]
    save("carpet", c, (loop - .55) * .68 + .07 * strand * loop + .03 * fuzz, .90)
    for level in range(1, WET + 1):
        w = level / WET                      # soaking in: a little darker, a lot shinier
        save(f"carpet_damp_{level}", c * (1 - .11 * w), "carpet", .90 - .44 * w)
    # Too wet to soak in: puddles, then fluid. One texture for every mix of corners, all cut from the same
    # tileable pattern, so that wherever two blocks meet they agree, and no shore ever ends at a block's edge.
    # Two cuts of it, the same along the edges and different inside, so that it does not repeat every block.
    rise = grain(1, 4) * .8 + grain(5, 26) * .36 - .22 * loop
    state = rng.bit_generator.state; other = grain(1, 4) * .8 + grain(5, 26) * .36 - .22 * loop; rng.bit_generator.state = state
    inner = smooth(4, 70, np.minimum(np.minimum(X, 256 - X), np.minimum(Y, 256 - Y)))
    ranks = [np.interp(r, np.sort(rise.ravel()), np.linspace(0, 1, N * N)) for r in (rise, rise * (1 - inner) + other * inner)]
    murk = flat(FLUID); u, v = X / 256, Y / 256
    bump = (loop - .55) * .68 + .07 * strand * loop + .03 * fuzz
    for n in range(1, POOL ** 4 - 1):
        nw, ne, sw, se = (n // POOL ** k % POOL for k in range(4))
        w = ((nw * (1 - u) + ne * u) * (1 - v) + (sw * (1 - u) + se * u) * v) / (POOL - 1)
        for cut, rank in enumerate(ranks):
          over = w * 1.24 - .12 - rank                                    # above 0: under fluid
          pool = smooth(-.035, .035, over); soaked = smooth(-.42, .0, over) * smooth(0, .22, w)   # sodden and dark long before that
          wetted = c * (.89 * (1 - soaked[..., None] * (.74, .76, .80)))
          save(f"carpet_soaked_{nw}{ne}{sw}{se}{cut}", wetted * (1 - pool[..., None]) + murk * pool[..., None],
             bump * (1 - pool) * (1 - .75 * soaked), (.46 - .30 * soaked) * (1 - pool) + .05 * pool, half=True)

def ceiling():
    """Mineral-fibre tiles. The metal grid between them is a real model, so each tile stands alone."""
    edge = np.minimum(np.minimum(X, Y), 256 - np.maximum(X, Y))
    def tile():
        pits = np.maximum(smooth(2.0, 2.6, grain(45, 85)), smooth(2.1, 2.6, grain(14, 30)))
        face = grain(60, 250)
        return (flat((206, 201, 186)) + (1.7 * face + 1.2 * grain(2, 5))[..., None] - pits[..., None] * 50,
                .015 * face - .42 * pits, np.full((N, N), .93))
    def ring(cx, cy, size):
        a = np.arctan2(Y - cy, X - cx)
        wob = sum(rng.uniform(.03, .09) * np.sin(n * a + rng.uniform(0, 6)) for n in (2, 3, 5, 7))
        return np.hypot(X - cx, Y - cy) / size / (1 + wob)
    def stain(colour, rings):
        for d, strength in rings:
            colour = tint(colour, smooth(1, .75, d), np.array((.04, .08, .15)) * strength)
            colour = tint(colour, np.exp(-((d - .96) / .035) ** 2), np.array((.10, .16, .23)) * strength)
        return colour
    a, b = tile(), tile()
    save("tile_a", *a); save("tile_b", *b); save("tile_c", *tile()); save("tile_d", *tile())
    save("tile_stain1", stain(a[0], [(ring(96, 118, 58), 1), (ring(112, 110, 34), .8)]), *a[1:])
    save("tile_stain2", stain(b[0], [(ring(140, 132, 112), .9), (ring(150, 120, 78), 1), (ring(132, 140, 40), 1.1)]), *b[1:])
    def broken(d, k):                                              # a dent, and cracks running out of it
        for spoke in range(5):
            x, y, angle = 128, 122, spoke * 1.26 + rng.normal(0, .25)
            for s in range(int(rng.uniform(9, 17))):
                nx, ny = x + 6 * math.cos(angle), y + 6 * math.sin(angle)
                d.line([(x*k, y*k), (nx*k, ny*k)], fill=255, width=max(1, round((2.2 - .11 * s) * k))); x, y, angle = nx, ny, angle + rng.normal(0, .35)
        d.polygon([((128 + r * math.cos(t * .7)) * k, (122 + r * math.sin(t * .7)) * k) for t, r in enumerate((15, 21, 12, 19, 24, 14, 20, 16, 13))], fill=255)
    chip = drawn(broken, .4)
    save("tile_crack", tint(a[0], chip, (.30, .34, .40)), a[1] - .5 * chip * (1 + .2 * grain(20, 90)), a[2])
    # Darkness above the tiles and down the holes. A black metal reflects nothing at all; anything else keeps a faint sheen.
    save("plenum", flat((0, 0, 0)), 0 * X, 1.0, metal=1)
    save("trim", flat((210, 206, 194)) + (.8 * grain(2, 8) + .7 * grain(90, 250))[..., None], .01 * grain(90, 250), .38)

    # Fixture: prismatic diffuser with two tubes showing through along x.
    pyramid = 1 - np.maximum(np.abs(X % 12.8 - 6.4), np.abs(Y % 12.8 - 6.4)) / 6.4
    tubes = np.exp(-((Y - 84) / 26) ** 2) + np.exp(-((Y - 172) / 26) ** 2)
    for name, rgb, glow in (*((t, v[0], v[1]) for t, v in TINTS.items()), ("off", (126, 126, 116), 0)):
        lit = .90 + .10 * tubes if glow else 1
        save(f"light_{name}", flat(rgb) * ((.92 + .08 * pyramid) * lit)[..., None], .35 * pyramid - .1, .22,
             glow * (.72 + .28 * np.clip(tubes, 0, 1)) if glow else 0.0)

def details():
    def slots(d, k):
        for cy in (84, 172):
            d.rectangle([100*k, (cy-18)*k, 108*k, (cy+8)*k], fill=255); d.rectangle([148*k, (cy-14)*k, 156*k, (cy+8)*k], fill=255)
            d.ellipse([119*k, (cy+12)*k, 137*k, (cy+28)*k], fill=255)
        d.ellipse([122*k, 122*k, 134*k, 134*k], fill=120)
    rim = drawn(lambda d, k: [d.rounded_rectangle([62*k, (cy-36)*k, 194*k, (cy+36)*k], 24*k, outline=255, width=int(3*k)) for cy in (84, 172)], .5)
    hole = drawn(slots, .3)
    c = flat((222, 212, 180)) + grain(2, 6)[..., None]
    save("socket", tint(tint(c, rim, (.25, .25, .27)), hole, (.88, .88, .88)), -.3 * rim - .9 * hole, .35)

def manila():
    """Floorboards, furniture, doors and papers of the Manila Room, and the fluid in the Blackout Zones."""
    along = grain(1, 200, (FX < 7) & (FY > 8)); figure = grain(1, 14, FX < 3)
    board, y = (Y // 64).astype(int), Y % 64
    tone, joint = np.array([.02, -.05, .05, -.02])[board], np.array([40, 168, 104, 232])[board]
    gap = np.maximum(smooth(1.6, .5, np.minimum(y, 64 - y)), smooth(1.4, .5, np.abs(X - joint)))
    wear = grain(2, 5)
    save("boards", tint(flat((150, 108, 68)) * (1 + tone + .045 * along + .05 * figure)[..., None], gap, (.72, .74, .78)),
         .3 + .05 * along - .9 * gap, .46 + .04 * wear + .25 * gap)
    oak = flat((112, 76, 46)); planks = oak * (1 + .075 * along + .045 * figure)[..., None]
    save("oak", planks, .05 * along, .42); save("oak_up", planks.swapaxes(0, 1), .05 * along.T, .42)       # lying, and standing

    up = grain(1, 200, (FY < 7) & (FX > 8)); upf = grain(1, 14, FY < 3)
    grainy = oak * .94 * (1 + .06 * up + .06 * upf)[..., None]
    for name, panels in (("door_top", ((30, 82), (108, 256 + 20))), ("door_low", ((-20, 30), (60, 226)))):        # six sunk panels in all
        side = np.maximum(np.minimum(X - 32, 116 - X), np.minimum(X - 140, 224 - X))
        d = np.maximum.reduce([np.minimum(side, np.minimum(Y - top, bottom - Y)) for top, bottom in panels])
        groove = np.exp(-((d - 4) / 3.2) ** 2); raised = smooth(6, 18, d)
        save(name, tint(grainy, groove, (.34, .34, .36)), .2 + .05 * up - .7 * groove + .25 * raised * (d > 0), .40)

    def writing(d, k):
        for n in range(15):
            y0, x = 30 + n * 14, 26
            if n in (5, 10): continue
            while x < (150 if n in (4, 9, 14) else 220):
                w = rng.uniform(6, 26); d.line([(x*k, (y0 + rng.uniform(-1, 1))*k), ((x + w)*k, (y0 + rng.uniform(-1, 1))*k)], fill=190, width=int(3.4*k)); x += w + 6
    save("paper", tint(flat((232, 224, 200)) + (1.5 * grain(2, 8))[..., None], drawn(writing, .6), (.62, .60, .52)), .02 * grain(20, 90), .92)
    card = flat((205, 168, 104)) * (1 + .025 * grain(1, 6) + .03 * grain(60, 250))[..., None]
    for n, label in enumerate(logo.LABELS):
        ink, sticker = (np.asarray(m) / 255 for m in logo.cover(label, N, (10.2, 7.8)))
        edge = smooth(7, 3, np.minimum(np.minimum(X, 256 - X), np.minimum(Y, 256 - Y)))
        front = card * (1 - sticker[..., None]) + flat((236, 229, 208)) * sticker[..., None]
        save(f"folder_{n}", tint(tint(front, edge, (.22, .24, .28)), ink, (.74, .78, .82)), .03 * grain(20, 90) + .1 * sticker - .15 * edge, .88)
    save("fluid", flat(FLUID), .02 * grain(1, 4), .05)
    save("brass", flat((168, 132, 66)) + (3 * grain(20, 120))[..., None], .02 * grain(20, 120), .26)

    # The radio's front: cloth over the speaker, a lit dial, two knobs. Something is playing.
    cloth = drawn(lambda d, k: d.rounded_rectangle([20*k, 34*k, 140*k, 222*k], 16*k, fill=255), .6)
    dial = drawn(lambda d, k: d.rounded_rectangle([156*k, 40*k, 238*k, 122*k], 8*k, fill=255), .6)
    marks = drawn(lambda d, k: [d.line([(x*k, 62*k), (x*k, (78 if n % 3 else 92)*k)], fill=255, width=int(2.4*k)) for n, x in enumerate(range(166, 232, 9))], .3)
    needle = drawn(lambda d, k: d.line([(204*k, 48*k), (204*k, 114*k)], fill=255, width=int(3*k)), .3)
    knobs = drawn(lambda d, k: [d.ellipse([(x-15)*k, 163*k, (x+15)*k, 193*k], fill=255) for x in (176, 218)], .5)
    trim = np.clip(drawn(lambda d, k: [d.rounded_rectangle([14*k, 28*k, 146*k, 228*k], 20*k, outline=255, width=int(5*k)),
                                       d.rounded_rectangle([150*k, 34*k, 244*k, 128*k], 12*k, outline=255, width=int(5*k))], .5), 0, 1)
    thread = np.sin(2 * np.pi * X / 6.4) * np.sin(2 * np.pi * Y / 6.4)
    face = oak * (1.1 + .06 * along + .06 * figure)[..., None]
    lay = lambda under, m, over: under * (1 - m[..., None]) + over * m[..., None]
    face = lay(face, cloth, flat((128, 104, 66)) * (1 + .22 * thread)[..., None]); face = lay(face, trim, flat((176, 142, 76)))
    face = lay(face, dial, flat((255, 206, 120))); face = lay(face, np.clip(marks + needle, 0, 1) * dial, flat((70, 34, 14))); face = lay(face, knobs, flat((44, 30, 20)))
    save("radio", face, .15 * thread * cloth + .5 * knobs + .35 * trim - .15 * dial, .42 + .4 * cloth - .2 * dial, .42 * dial * (1 - np.clip(marks + needle, 0, 1)))

def flask():
    """An ordinary metal water bottle. Nothing on it says what is inside."""
    save("steel", flat((158, 160, 160)) * (1 + .035 * grain(60, 250, FY < 6) + .02 * grain(1, 5))[..., None], .02 * grain(60, 250, FY < 6), .34)

def build(out):
    global OUT
    OUT = out; out.mkdir(parents=True, exist_ok=True)
    wood(walls()); carpet(); ceiling(); details(); manila(); flask()
    with ThreadPoolExecutor(8) as pool: list(pool.map(lambda j: j(), jobs))
    keep = {f"{n}{s}" for n in names for s in (".png", "_height.png", "_mer.png", ".texture_set.json")}
    for f in out.iterdir():
        if f.name not in keep: f.unlink()                    # left over from an older build
    y, x = (np.mgrid[0:32, 0:32] - 15.5) / 15.5; soft = np.clip(1 - np.hypot(x, y), 0, 1) ** 1.6
    mote = np.dstack([np.full((32, 32, 3), 255), soft * 255]).astype("uint8")
    (out.parent / "particle").mkdir(exist_ok=True); Image.fromarray(mote).save(out.parent / "particle/backrooms_mote.png")
    return names
