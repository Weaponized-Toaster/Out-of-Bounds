"""The flashlight as you hold it: an ordinary black one, with a wide head, a ring of bare metal and a brass button.

It lies along z, with the lens towards -z, which is where people look, and the middle of the grip at PIVOT. Each part is round:
eight flat slabs, turned a little further each time, of which only the outsides are drawn, with discs in between.
"""
import math
import numpy as np
from PIL import Image

PIVOT = (0, 24, 0)          # what is at this height in a held model lies in the hand
FRONT, BACK = -7.0, 5.0     # its ends, in sixteenths of a block
SCALE = 16                  # pixels for each of those
SIZE = 256
# (from, to, radius, material), front to back
PARTS = [(-7.0, -6.5, 2.3, "rim"), (-6.5, -4.2, 2.2, "black"), (-4.2, -3.5, 1.95, "black"), (-3.5, -2.8, 1.65, "black"), (-2.8, -2.3, 1.45, "steel"), (-2.3, -.6, 1.2, "black"),
         *[(-.6 + k * .7, -.6 + k * .7 + .35, 1.32, "grip") for k in range(6)], *[(-.6 + k * .7 + .35, -.6 + k * .7 + .7, 1.16, "grip") for k in range(6)], (3.6, 4.1, 1.2, "black"), (4.1, 5.0, 1.28, "steel")]
DISCS = {"lens": (128, 0), "black": (192, 0), "steel": (128, 64), "tail": (192, 64)}     # next to the sides, which take up the left half
# where it is, and how it is turned, in the hand: (position, rotation), worked out from how the game holds a trident
POSES = {"first_main": ([-2.43, 4.59, -3.68], [67.49, 60.08, -62.69]), "first_off": ([-13.2, 2.4, 11.5], [174.56, -5.57, 180.0]),
         "third_main": ([0.0, -2.0, 0.0], [21.43, 0.0, 0.0]), "third_off": ([0.0, -2.0, 0.0], [21.43, 0.0, 0.0])}


def geometry():
    cubes = []
    for start, stop, r, _ in PARTS:
        half = r * math.tan(math.pi / 16)
        for k in range(8):
            a, b = (start - FRONT) * SCALE, (stop - FRONT) * SCALE
            cubes.append({"origin": [round(-half, 4), round(PIVOT[1] - r, 4), start], "size": [round(2 * half, 4), round(2 * r, 4), stop - start],
                          "pivot": list(PIVOT), "rotation": [0, 0, k * 22.5], "uv": {"up": {"uv": [k * 8, b], "uv_size": [8, a - b]}, "down": {"uv": [k * 8 + 64, a], "uv_size": [8, b - a]}}})   # upwards, the picture has its top at the back
    def disc(z, r, name, face):
        u, v = DISCS[name]; r *= 1.015; cubes.append({"origin": [-r, PIVOT[1] - r, z], "size": [2 * r, 2 * r, 0], "uv": {face: {"uv": [u, v], "uv_size": [64, 64]}}})
    disc(-6.75, 2.3, "lens", "north"); disc(BACK, 1.28, "tail", "south")
    for z, r, name in ((-6.5, 2.3, "black"), (-4.2, 2.2, "black"), (-3.5, 1.95, "black"), (-2.8, 1.65, "black"), (-2.3, 1.45, "steel"), *[(-.6 + k * .7 + .35, 1.32, "black") for k in range(6)]): disc(z, r, name, "south")
    for z, r, name in (*[(-.6 + k * .7, 1.32, "black") for k in range(6)], (4.1, 1.28, "steel")): disc(z, r, name, "north")
    y = PIVOT[1] + 1.1; whole = {"uv": [128, 128], "uv_size": [32, 32]}
    cubes.append({"origin": [-.42, y, -1.9], "size": [.84, .34, 1.0], "uv": {f: whole for f in ("up", "north", "south", "east", "west")}})
    return {"format_version": "1.16.0", "minecraft:geometry": [{"description": {"identifier": "geometry.backrooms_flashlight", "texture_width": SIZE, "texture_height": SIZE,
        "visible_bounds_width": 4, "visible_bounds_height": 4, "visible_bounds_offset": [0, 1, 0]},
        "bones": [{"name": "flashlight", "binding": "q.item_slot_to_bone_name(c.item_slot)", "pivot": list(PIVOT), "cubes": cubes}]}]}


def textures():
    """The colours, and for Vibrant Visuals how metallic, glowing and rough everything is."""
    rng = np.random.default_rng(11); im = np.zeros((SIZE, SIZE, 4)); mer = np.zeros((SIZE, SIZE, 3)); mer[..., 2] = 200
    noise = lambda h, w, s: np.asarray(Image.fromarray(rng.random((max(2, h // s), max(2, w // s))).astype("float32")).resize((w, h), Image.BICUBIC))
    look = {"black": ((34, 35, 38), (90, 0, 95)), "rim": ((26, 27, 29), (90, 0, 80)), "grip": ((22, 22, 24), (0, 0, 175)), "steel": ((176, 180, 182), (245, 0, 85))}
    # the sides: across is around it, down is front to back
    rows = int((BACK - FRONT) * SCALE); grain = noise(rows, 128, 1) - .5; blotch = noise(rows, 128, 9) - .5
    for start, stop, r, name in PARTS:
        a, b = round((start - FRONT) * SCALE), round((stop - FRONT) * SCALE); colour, m = look[name]
        t = np.array(colour)[None, None] * (1 + .10 * grain[a:b, :, None] + .16 * blotch[a:b, :, None]); g = np.tile(np.array(m, float), (b - a, 128, 1))
        if name in ("black", "rim"):                                    # paint, worn down to the metal along the edges, here and there
            edge = np.minimum(np.arange(b - a), np.arange(b - a)[::-1])[:, None]; worn = np.clip((noise(b - a, 128, 5) - .66 - edge * .10) * 9, 0, 1)
            t = t * (1 - worn[..., None]) + np.array((132, 134, 134)) * worn[..., None]; g[..., 0] += 140 * worn; g[..., 2] += 30 * worn
        if name == "steel": t *= 1 + .10 * np.sin(np.arange(a, b) * 2.6)[:, None, None]
        t[0] *= .8; im[a:b, :128, :3] = t; im[a:b, :128, 3] = 255; mer[a:b, :128] = g
    for _ in range(9):                                                  # a few scratches
        x, y, l = rng.integers(0, 128), rng.integers(4, 90), rng.integers(4, 12)
        for k in range(l): im[y + k, (x + k // 3) % 128, :3] = im[y + k, (x + k // 3) % 128, :3] * .5 + 62
    v, u = np.mgrid[0:64, 0:64]; r = np.hypot(u - 31.5, v - 31.5) / 32; angle = np.arctan2(v - 31.5, u - 31.5)
    def disc(name, colour, m):
        x, y = DISCS[name]; im[y:y + 64, x:x + 64, :3] = colour; im[y:y + 64, x:x + 64, 3] = np.where(r <= 1, 255, 0); mer[y:y + 64, x:x + 64] = m
    disc("black", np.array((28, 29, 31)) * (1 + .1 * (noise(64, 64, 2)[..., None] - .5)), (90, 0, 110))
    disc("steel", np.array((168, 172, 174)) * (1 + .06 * np.sin(r * 90))[..., None], (245, 0, 90))
    disc("tail", np.array((160, 164, 166)) * np.where(r < .62, .82, 1)[..., None] * (1 + .05 * np.sin(r * 90))[..., None], (245, 0, 90))
    # behind the glass: a faceted mirror, with a bulb in the middle of it
    shine = .55 + .45 * np.cos(angle * 2 - .8) ** 2; facets = 1 + .04 * np.sign(np.sin(angle * 12)) * np.sign(np.sin(r * 22))
    glass = np.array((206, 204, 190)) * (shine * facets * (1 - .45 * np.clip(r, 0, 1) ** 2))[..., None]
    glass = np.where((r < .24)[..., None], np.array((120, 112, 92)) * (1.2 - r * 2)[..., None], glass); glass = np.where((r < .15)[..., None], (255, 250, 226), glass); glass = np.where((r > .88)[..., None], (24, 25, 27), glass)
    m = np.zeros((64, 64, 3)); m[...] = (235, 0, 30); m[r > .88] = (90, 0, 90); m[r < .15] = (0, 60, 40); disc("lens", glass, m)
    # the button, ribbed for a thumb
    b = np.array((196, 146, 66)) * (1 + .22 * np.sign(np.sin(np.arange(32) * .78)))[:, None, None] * np.ones((32, 32, 1)); im[128:160, 128:160, :3] = b; im[128:160, 128:160, 3] = 255; mer[128:160, 128:160] = (240, 0, 95)
    return Image.fromarray(im.clip(0, 255).astype("uint8")), Image.fromarray(mer.clip(0, 255).astype("uint8"))
