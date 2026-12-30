"""Block definitions and 3D models. Positions are in pixels (16 per block): x east, y up, z south."""
import itertools, math
from textures import POOL, SKIRT, TINTS, WET

FORMAT = "1.21.90"
SIDES = ("n", "e", "s", "w")
CORNERS = ("nw", "ne", "sw", "se")
ACROSS = {"n": "s", "s": "n", "e": "w", "w": "e"}
SKIRT_PARTS = ("n", "e", "s", "w", "nw", "ne", "se", "sw")
WALL_WEAR = ("a", "b", "c", "bubble", "ghost", "scuff", "crack", "stain0", "stain1", "stain2", "stain3")
TILES = ("a", "b", "c", "d", "stain1", "stain2", "crack", "missing", "vent")
LAMPS = {"light": "warm", "light_cool": "cool", "light_green": "green"}
ALL = ("north", "south", "east", "west", "up", "down")

# ---------- models ----------
def cube(x0, y0, z0, x1, y1, z1, mat=None, faces=ALL, picture=None):
    """One box. Textures are pinned to the block grid, so patterns run on across separate boxes.
    mat: one material name, or one per face. picture: faces that show their whole texture instead. Model files have x flipped."""
    def span(a, b):
        w = min((b - a) * 16, 256); return min(max(a * 16, 0), 256 - w), w
    x, z, y = span(x0, x1), span(z0, z1), span(16 - y1, 16 - y0)
    uv = {}; long = (x1 - x0, y1 - y0, z1 - z0); size = max(long)
    for f in faces:
        u, v = (x, z) if f in ("up", "down") else (z if f in ("east", "west") else x, y)
        uv[f] = {"uv": [0, 0], "uv_size": [256, 256]} if picture and f in picture else {"uv": [u[0], v[0]], "uv_size": [u[1], v[1]]}
        m = mat.get(f) if isinstance(mat, dict) else mat
        if m == "grain":                                     # wood: runs the long way of the piece, upright if in doubt
            run = 1 if long[1] > size - .1 else 0 if long[0] > size - .1 else 2; across = 2 if f in ("east", "west") else 0; other = 2 if f in ("up", "down") else 1
            m = "standing" if run == other or (run not in (across, other) and other == 2 and long[2] > long[0]) else None
        if m: uv[f]["material_instance"] = m
    return {"origin": [8 - x1, y0, z0 - 8], "size": [x1 - x0, y1 - y0, z1 - z0], "uv": uv}

def turned(side, box):
    """Takes a box drawn against the west edge and moves it to another side."""
    x0, y0, z0, x1, y1, z1 = box
    return {"w": box, "e": (16 - x1, y0, z0, 16 - x0, y1, z1), "n": (z0, y0, x0, z1, y1, x1), "s": (z0, y0, 16 - x1, z1, y1, 16 - x0)}[side]

def skirt_part(part, top=False):
    """One stretch of skirting board; or upside down, of the moulding under a ceiling."""
    out = []
    for y0, y1, d in ((a / 16 for a in step) for step in SKIRT):
        x = (0, d) if "w" in part else (16 - d, 16) if "e" in part else (d, 16 - d)
        z = (0, d) if "n" in part else (16 - d, 16) if "s" in part else (d, 16 - d)
        # Sides stop short of the corners and corner posts fill them, so nothing overlaps.
        if top: y0, y1 = 16 - y1, 16 - y0
        out.append(cube(x[0], y0, z[0], x[1], y1, z[1], faces=[f for f in ALL if f != ("up" if top else "down") and not
            (part in ("n", "s") and f in ("east", "west")) and not (part in ("e", "w") and f in ("north", "south"))]))
    return out

def socket(side):
    x0, y0, z0, x1, y1, z1 = turned(side, (0, 5, 6.25, .375, 10, 9.75))
    return [cube(x0, y0, z0, x1, y1, z1, "socket", ALL, ({"w": "east", "e": "west", "n": "south", "s": "north"}[side],))]

def door_frame(side, top):
    """Lining and architrave of one side of a doorway; the top one also carries its half of the head."""
    boxes, heads = [(0, 0, 0, 1.5, 14.5 if top else 16, 16)], []
    for z0, z1 in ((-1.625, 0), (16, 17.625)):
        for a, b in ((-2.5, 0), (0, 1.5)): boxes.append((a, 0, z0, b, 14.5 if top else 16, z1))
        if top: heads += [(a, y, z0, b, y1, z1) for a, b in ((-2.5, 0), (0, 16)) for y, y1 in ((14.5, 16), (16, 19))]
    if top: heads.append((0, 14.5, 0, 16, 16, 16))
    level = {f: "standing" for f in (("up", "down") if side in "ns" else ())}             # the head: grain along its length
    return [cube(*turned(side, b), dict.fromkeys(ALL, "standing") | {"up": None, "down": None}) for b in boxes] + [cube(*turned(side, b), level) for b in heads]

def arch(side, steps=44):
    """A quarter of an arch, filled in above the curve. Two facing blocks make the full archway."""
    out = []
    for n in range(steps):
        a, b = (math.pi / 2 * (n + k) / steps for k in (0, 1))                # even steps around the curve
        x0, x1, y = 16 - 16 * math.cos(a), 16 - 16 * math.cos(b), 16 * math.sin((a + b) / 2)
        if 16 - y < .05: break
        faces = ["down", *(("north", "south") if side in "ew" else ("east", "west")), {"w": "east", "e": "west", "n": "south", "s": "north"}[side]]
        out.append(cube(*turned(side, (x0, y, 0, x1, 16, 16)), faces=faces))
    return out

def ceiling():
    """A quarter of a two-block tile. The metal grid is one thin line, on the outer edges only, barely proud of the tiles."""
    side = ("north", "south", "east", "west")
    return {"grid_w": [cube(0, 0, 0, .375, .5, 16, "trim", ("down", "east", "west"))], "grid_n": [cube(0, .01, 0, 16, .5, .375, "trim", ("down", "north", "south"))],
            "tile": [cube(0, .1875, 0, 16, 1.75, 16, dict.fromkeys((*side, "up"), "plenum"))],
            "vent": [cube(0, .875, 0, 16, 6, 16, "plenum", ("down",)), *(cube(0, .375, .5 + 1.6 * n, 16, .75, 1.3 + 1.6 * n, "trim") for n in range(10))],
            "vent_w": [cube(.375, .125, 0, 1.75, 1, 16, "trim")], "vent_e": [cube(14.625, .125, 0, 16, 1, 16, "trim")],
            "vent_n": [cube(0, .13, .375, 16, 1, 1.75, "trim")], "vent_s": [cube(0, .13, 14.625, 16, 1, 16, "trim")]}

def fixture(half):
    """Half of a two-block light: diffuser set into a metal frame that stands proud of the ceiling."""
    f = lambda *b: cube(*((16 - b[3], b[1], b[2], 16 - b[0], b[4], b[5]) if half else b), "trim")
    return [cube(0, .5, 0, 16, 2, 16, dict.fromkeys(("north", "south", "east", "west", "up"), "trim")), f(0, -.5, 0, 1, 1, 16), f(1, -.5, 0, 16, 1, 1), f(1, -.5, 15, 16, 1, 16)]

def debris():
    """A ceiling tile that came down, and what broke off it."""
    return [cube(2, 0, 3, 14, .75, 13.5), cube(14.25, 0, 5, 15.5, .5, 6.5), cube(3, 0, 14, 4.25, .5, 15), cube(.5, 0, 9, 1.5, .375, 10)]

def door(side, top, closed):
    """Half of one door: across its doorway, or standing open, flat against the side it hangs on."""
    if closed:
        faces = ("north", "south") if side in "ew" else ("east", "west")
        leaf = cube(*turned(side, (1.5, 0 if top else .25, 6.75, 14.5, 14.5 if top else 16, 9.25)), dict.fromkeys(ALL, "grain") | dict.fromkeys(faces, "door_top" if top else "door_low"), picture=faces)
        return [leaf, *([] if top else [cube(*turned(side, b), "brass") for b in ((11.75, 13.5, 5.25, 13.25, 15, 10.75), (11.5, 13.25, 6.5, 13.5, 15.25, 9.5))])]
    faces = ("east", "west") if side in "ew" else ("north", "south")
    leaf = cube(*turned(side, (1.5, 0 if top else .25, .25, 4, 14.5 if top else 16, 15.75)), dict.fromkeys(ALL, "grain") | dict.fromkeys(faces, "door_top" if top else "door_low"), picture=faces)
    knob = [] if top else [cube(*turned(side, b), "brass") for b in ((4, 13.5, 2, 5.5, 15, 3.5), (4, 13.25, 1.75, 4.25, 15.25, 3.75))]
    return [leaf, *knob]

FOLDER = (10.2, 7.8)
# What lies on the table, as if someone had been in a hurry: (x, z) from its middle, turned how far (degrees, anticlockwise), on top of how many others.
FOLDERS = [(-7.2, -5.2, 24, 0), (5.6, -7.6, -13, 0), (-5.4, 7.2, -21, 0), (8.2, 3.4, 68, 0), (.6, .4, -38, 1)]
SHEETS = [(-1.2, -9.6, 38), (2.6, 9.8, 12), (-10.6, 1.6, -64)]

def lying(x, z, size, y, high, turn, mats, top):
    """Something flat on the table: (the quarter its middle is in, the piece)."""
    quarter = ("s" if z >= 0 else "n") + ("e" if x >= 0 else "w"); x, z = x % 16, z % 16; w, d = size
    piece = {"origin": [8 - x - w / 2, y, z - d / 2 - 8], "size": [w, high, d], "pivot": [8 - x, y, z - 8], "rotation": [0, -turn, 0],
             "uv": {f: {"uv": [0, 0], "uv_size": [16, 8], "material_instance": mats} for f in ALL}}
    piece["uv"]["up"] = {"uv": [256, 256], "uv_size": [-256, -256], "material_instance": top}; return quarter, piece        # its lower edge faces south, before it is turned
def desk():
    out = [lying(x, z, (5.5, 7.2), 14 + .02 * n, .04, a, "trim", "paper") for n, (x, z, a) in enumerate(SHEETS)]
    return out + [lying(x, z, FOLDER, 14.08 + .3 * on, .3, a, "trim", f"folder_{n}") for n, (x, z, a, on) in enumerate(FOLDERS)]

def table(quarter):
    """A quarter of an eight-sided table, two blocks across, with a cupboard under it and the folders of the M.E.G. on top."""
    def put(x0, y0, z0, x1, y1, z1, *a, **k):               # drawn as the north-west quarter: the middle is at 16, 16
        if "e" in quarter: x0, x1 = 16 - x1, 16 - x0
        if "s" in quarter: z0, z1 = 16 - z1, 16 - z0
        return cube(x0, y0, z0, x1, y1, z1, *(a or ('grain',)), **k)
    R = 15.5; bend = R * math.tan(math.pi / 8)
    out = [put(16 - R, 12.5, 16 - bend, 16, 14, 16)]
    steps = 24
    for n in range(steps):
        a, b = (bend + (R - bend) * (n + k) / steps for k in (0, 1))
        out.append(put(16 - (R + bend - (a + b) / 2), 12.5, 16 - b, 16, 14, 16 - a))
    out += [put(6, 0, 6, 16, 12.5, 16), put(7, 1.25, 5.625, 15.5, 11.5, 6), put(5.625, 1.25, 7, 6, 11.5, 15.5),
            put(13.75, 6, 5.25, 14.5, 7.5, 5.625, "trim"), put(5.25, 6, 13.75, 5.625, 7.5, 14.5, "trim")]
    return out + [piece for q, piece in desk() if q == quarter]

def radio():
    """An old wooden radio on a small table, in the north-west corner of its room (so it brings its own skirting)."""
    legs = [cube(x, 0, z, x + 1.25, 10.5, z + 1.25, 'grain') for x in (2.5, 13.25) for z in (2.5, 13.25)]
    body = [cube(4, 12.25, 5, 14, 19, 10, {"south": "radio"}, picture=("south",)), cube(4.5, 19, 5.5, 13.5, 19.5, 9.5), cube(4.5, 11.75, 5.5, 5.5, 12.25, 9.5), cube(12.5, 11.75, 5.5, 13.5, 12.25, 9.5)]
    return [*legs, cube(2, 10.5, 2, 15, 11.75, 15), cube(3, 4, 3, 14, 4.75, 14), *body, *(c for p in ("n", "w", "nw", "ne", "sw") for c in skirt_part(p))]

def chair(side):
    legs = [(x, 0, z, x + 1.5, 7.5, z + 1.5) for x in (2.5, 12) for z in (2.5, 12)]
    back = [(2.5, 9, z, 3.75, 20, z + 1.5) for z in (2.5, 12)] + [(2.75, y, 4, 3.5, y + 2, 12) for y in (11, 14.5, 17.75)]
    return [cube(*turned(side, b), 'grain') for b in (*legs, (2.25, 7.5, 2.25, 13.75, 9, 13.75), *back)]

def bottle():
    """An ordinary metal water bottle, unlabelled. Three crossed boxes make it round enough."""
    ring = lambda r, y0, y1, mat=None: [cube(8 - a, y0, 8 - b, 8 + a, y1 - .02 * n, 8 + b, mat) for n, (a, b) in enumerate(((r, r * .42), (r * .74, r * .74), (r * .42, r)))]
    return ring(2.6, 0, 7) + ring(2.1, 7, 7.5) + ring(1.8, 7.5, 9.25, "trim")

def crate():
    """A wooden box, nailed shut: planks inside a frame."""
    posts = [(x, 0, z, x + 1.75, 11, z + 1.75) for x in (1, 13.25) for z in (2, 12.25)]
    rails = [(2.75, y, z, 13.25, y + 1.75, z + 1.75) for y in (0, 9.25) for z in (2, 12.25)] + [(x, y, 3.75, x + 1.75, y + 1.75, 12.25) for y in (0, 9.25) for x in (1, 13.25)]
    lid = [(.75, 11, 1.75 + 3.15 * n, 15.25, 12, 4.8 + 3.15 * n) for n in range(4)]
    return [cube(1.5, .25, 2.5, 14.5, 10.75, 13.5, "boards")] + [cube(*b, "grain") for b in (*posts, *rails, *lid)]

MODELS = {
    "bottle": {"all": bottle()}, "crate": {"all": crate()},
    "door": {f"{s}_{'top' if t else 'low'}{'_shut' if c else ''}": door(s, t, c) for s in SIDES for t in (0, 1) for c in (0, 1)} |
            {f"{s}_{'top' if t else 'low'}_frame": door_frame(s, t) + door_frame(ACROSS[s], t) for s in SIDES for t in (0, 1)},
    "radio": {"all": radio()}, "moulding": {f"{'top_' if t else ''}{p}": skirt_part(p, t) for p in SKIRT_PARTS for t in (False, True)},
    "table": {q: table(q) for q in ("nw", "ne", "sw", "se")}, "chair": {s: chair(s) for s in "we"},
    "skirting": {**{p: skirt_part(p) for p in SKIRT_PARTS}, **{f"socket_{s}": socket(s) for s in SIDES}},
    "door_frame": {f"{s}_{'top' if t else 'low'}": door_frame(s, t) for s in SIDES for t in (0, 1)},
    "arch": {s: arch(s) for s in SIDES}, "ceiling": ceiling(), "light_a": {"all": fixture(0)}, "light_b": {"all": fixture(1)},
    "debris": {"all": debris()}}

def soaked():
    """The top of a block, the right way round: the game turns textures on top by half a turn, unless told otherwise."""
    top = cube(0, 0, 0, 16, 16, 16, faces=("up",)); top["uv"]["up"] = {"uv": [256, 256], "uv_size": [-256, -256]}; return [top]
MODELS["soaked"] = {"all": soaked()}

# ---------- blocks ----------
def state(name, value): return f"q.block_state('backrooms:{name}') == " + (f"'{value}'" if isinstance(value, str) else str(value))
def look(tex, *extra):
    return {"minecraft:material_instances": {k: {"texture": f"backrooms_{t}", "render_method": "opaque"}
        for k, t in {"*": tex, **({"standing": f"{tex}_up"} if tex in ("oak", "paint") else {}), **{e: e for e in extra}}.items()}}
def shape(model, visible=None):
    g = {"identifier": f"geometry.backrooms_{model}"}
    return {"minecraft:geometry": {**g, "bone_visibility": visible} if visible else g}
SOLID = {"minecraft:geometry": "minecraft:geometry.full_block", "minecraft:light_dampening": 15}
OPEN = {"minecraft:light_dampening": 0}                                      # solid to walk into, lets light through
PROP = {**OPEN, "minecraft:collision_box": False, "minecraft:selection_box": False, "minecraft:replaceable": {}}

def span(b): return {"origin": [b[0] - 8, b[1], b[2] - 8], "size": [b[3] - b[0], b[4] - b[1], b[5] - b[2]]}
def box(x, z, size, height): return {"origin": [x - 8, 0, z - 8], "size": [size, height, size]}

def variants(name, values, textures):
    """One texture per state value."""
    return {"states": {f"backrooms:{name}": list(values)}, "components": look(textures[0]),
            "permutations": [{"condition": state(name, v), "components": look(t)} for v, t in list(zip(values, textures))[1:]]}

def door_boxes(side, opened):
    """What stops you, and what you can click. Open, there is nothing to bump into, and no box leans east or west: which way that counts is not documented."""
    if opened: return {"minecraft:collision_box": False, "minecraft:selection_box": span(turned(side, (0, 0, 0, 4, 16, 16)) if side in "ns" else (0, 0, 0, 16, 16, 16))}
    leaf = span(turned(side, (0, 0, 6.5, 16, 16, 9.5))); return {"minecraft:collision_box": leaf, "minecraft:selection_box": leaf}

BLOCKS = {                                                                   # name: (display name, sound, definition)
    "wall": ("Yellow Wallpaper", "wood", {**SOLID, **variants("wear", WALL_WEAR, [f"wall_{w}" for w in WALL_WEAR])}),
    "wall_base": ("Yellow Wallpaper (Lower)", "wood", {**SOLID, **variants("wear", ("a", "b", "tide"), ["base_a", "base_b", "base_tide"])}),
    "wall_pale": ("Pale Wall", "stone", {**SOLID, **variants("wear", ("a", "b", "stain", "base"), ["pale_a", "pale_b", "pale_stain", "pale_base"])}),
    "carpet": ("Old Carpet", "cloth", {**SOLID, "components": look("carpet")}),
    "carpet_damp": ("Damper Carpet", "cloth", {**SOLID, **variants("wet", range(1, WET + 1), [f"carpet_damp_{n}" for n in range(1, WET + 1)])}),
    "carpet_soaked": ("Soaked Carpet", "mud", {**OPEN, "states": {**{f"backrooms:{c}": list(range(POOL)) for c in CORNERS}, "backrooms:cut": [0, 1]},
        "components": {**look("carpet_soaked_10000"), **shape("soaked")},
        "permutations": [{"condition": " && ".join(state(c, v) for c, v in zip((*CORNERS, "cut"), mix)), "components": look("carpet_soaked_" + "".join(map(str, mix)))}
            for mix in itertools.product(*[range(POOL)] * 4, (0, 1)) if 0 < sum(mix[:4]) < 4 * (POOL - 1)]}),
    "plenum": ("Ceiling Void", "stone", {**SOLID, "components": look("plenum")}),
    "ceiling_edge": ("Ceiling Edge", "stone", {**SOLID, "components": look("trim")}),
    "subfloor": ("Subfloor", "stone", {**SOLID, "states": {"backrooms:build": list(range(1, 17))}, "components": look("plenum")}),
    "ceiling": ("Ceiling Tile", "stone", {**OPEN, "states": {"backrooms:tile": list(TILES), "backrooms:part": [0, 1, 2, 3]},
        "components": {**look("tile_a", "trim", "plenum"), **shape("ceiling", {
            "tile": f"!({state('tile', 'missing')} || {state('tile', 'vent')})", "vent": state("tile", "vent"),
            **{bone: f"({state('part', a)} || {state('part', b)})" for bone, a, b in (("grid_w", 0, 2), ("grid_n", 0, 1))},
            **{f"vent_{s}": f"{state('tile', 'vent')} && ({state('part', a)} || {state('part', b)})" for s, a, b in (("w", 0, 2), ("e", 1, 3), ("n", 0, 1), ("s", 2, 3))}})},
        "permutations": [{"condition": state("tile", t), "components": look(f"tile_{t}", "trim", "plenum")} for t in TILES[1:7]]}),
    **{name: (label, "glass", {**OPEN, "components": {**look(f"light_{LAMPS[name]}", "trim"), **shape("light_a"),
        "minecraft:light_emission": TINTS[LAMPS[name]][3]}}) for name, label in
        (("light", "Fluorescent Light"), ("light_cool", "Fluorescent Light (Cool)"), ("light_green", "Fluorescent Light (Ageing)"))},
    "light_panel": ("Fluorescent Panel", "glass", {**OPEN, "states": {"backrooms:tint": ["off", *TINTS], "backrooms:half": [0, 1]},
        "components": {**look("light_off", "trim"), **shape("light_a")},
        "permutations": [{"condition": state("tint", t), "components": look(f"light_{t}", "trim")} for t in TINTS] +
                        [{"condition": state("half", 1), "components": shape("light_b")}]}),
    "skirting": ("Skirting Board", "wood", {**PROP, "states": {**{f"backrooms:{p}": [False, True] for p in SKIRT_PARTS}, "backrooms:socket": ["none", *SIDES]},
        "components": {**look("skirting", "socket"), **shape("skirting", {**{p: f"q.block_state('backrooms:{p}')" for p in SKIRT_PARTS},
            **{f"socket_{s}": state("socket", s) for s in SIDES}})}}),
    "door_frame": ("Door Frame", "wood", {**PROP, "states": {"backrooms:side": list(SIDES), "backrooms:top": [False, True], "backrooms:wood": [False, True]},
        "permutations": [{"condition": "q.block_state('backrooms:wood')", "components": look("oak")}],
        "components": {**look("paint"), **shape("door_frame", {f"{s}_{'top' if t else 'low'}": f"({state('side', s)} || ({state('side', ACROSS[s])} && q.block_state('backrooms:wood'))) && {'' if t else '!'}q.block_state('backrooms:top')"
            for s in SIDES for t in (0, 1)})}}),                              # wooden ones go round doorways one block wide: both sides
    "arch": ("Archway", "stone", {**PROP, "states": {"backrooms:side": list(SIDES)},
        "components": {**look("pale_a"), **shape("arch", {s: state("side", s) for s in SIDES})}}),
    "manila_wall": ("Ornate Wallpaper", "wood", {**SOLID, "components": look("manila_wall")}),
    "brown_wall": ("Ornate Wallpaper (Old)", "wood", {**SOLID, "components": look("manila_wall")}),   # only in rooms built before 1.0
    "boards": ("Floorboards", "wood", {**SOLID, "components": look("boards")}),
    "door": ("Door", "wood", {**OPEN, "states": {"backrooms:side": list(SIDES), "backrooms:top": [False, True], "backrooms:open": [False, True]},
        "components": {**look("oak", "door_low", "door_top", "brass"), **shape("door", {f"{s}_{'top' if t else 'low'}{end}":
            f"{state('side', s)} && {'' if t else '!'}q.block_state('backrooms:top'){when}" for s in SIDES for t in (0, 1)
            for end, when in (("", " && q.block_state('backrooms:open')"), ("_shut", " && !q.block_state('backrooms:open')"), ("_frame", ""))})},
        "permutations": [{"condition": f"{state('side', s)} && {'' if o else '!'}q.block_state('backrooms:open')", "components": door_boxes(s, o)} for s in SIDES for o in (0, 1)]}),
    "moulding": ("Wooden Moulding", "wood", {**PROP, "states": {**{f"backrooms:{p}": [False, True] for p in SKIRT_PARTS}, "backrooms:top": [False, True]},
        "components": {**look("oak"), **shape("moulding", {f"{'top_' if t else ''}{p}": f"q.block_state('backrooms:{p}') && {'' if t else '!'}q.block_state('backrooms:top')"
            for p in SKIRT_PARTS for t in (0, 1)})}}),
    "radio": ("Radio", "wood", {**OPEN, "minecraft:collision_box": box(2, 2, 13, 16), "minecraft:selection_box": box(2, 2, 13, 16),
        "components": {**look("oak", "radio"), **shape("radio")}}),
    "table": ("Table", "wood", {**OPEN, "states": {"backrooms:quarter": ["nw", "ne", "sw", "se"]}, "minecraft:collision_box": box(0, 0, 16, 14),
        "components": {**look("oak", "trim", "paper", *(f"folder_{n}" for n in range(len(FOLDERS)))), **shape("table", {q: state("quarter", q) for q in ("nw", "ne", "sw", "se")})}}),
    "chair": ("Chair", "wood", {**OPEN, "states": {"backrooms:side": ["w", "e"]}, "minecraft:collision_box": box(2, 2, 12, 9),
        "components": {**look("oak"), **shape("chair", {s: state("side", s) for s in "we"})}}),
    # Level with the carpet around it; feet sink one, two or three pixels in. Ankle deep, no more.
    "fluid": ("Standing Fluid", "mud", {**SOLID, "states": {"backrooms:depth": [1, 2, 3]}, "components": {**look("fluid"), "minecraft:collision_box": box(0, 0, 16, 15)},
        "permutations": [{"condition": state("depth", n), "components": {"minecraft:collision_box": box(0, 0, 16, 16 - n)}} for n in (2, 3)]}),
    # The way out. It looks like any other wall, but there is nothing there to stop you, and now and then it fails.
    "thin_wall": ("Yellow Wallpaper", "wood", {**SOLID, "minecraft:collision_box": False, "states": {"backrooms:low": [False, True], "backrooms:glitch": [0, 1, 2, 3]},
        "components": look("wall_a"), "permutations": [{"condition": "q.block_state('backrooms:low')", "components": look("base_a")},
            *({"condition": state("glitch", n), "components": look(f"glitch{n}")} for n in (1, 2, 3)),
            *({"condition": state("glitch", n) + " && q.block_state('backrooms:low')", "components": look(f"glitch_base{n}")} for n in (1, 2, 3))]}),
    "almond_bottle": ("Metal Bottle", "metal", {**OPEN, "minecraft:collision_box": box(5, 5, 6, 9), "minecraft:selection_box": box(4, 4, 8, 10),
        "components": {**look("steel", "trim"), **shape("bottle")}}),
    "crate": ("Someone's Belongings", "wood", {**OPEN, "minecraft:collision_box": box(1, 1, 14, 12), "minecraft:selection_box": box(1, 1, 14, 12),
        "components": {**look("oak", "boards"), **shape("crate")}}),
    "debris": ("Fallen Ceiling Tile", "stone", {**PROP, "components": {**look("tile_crack"), **shape("debris")}}),
}

def build(dump, BP, RP):
    for old in (BP / "blocks").glob("*.json"): old.unlink()
    for name, (_, _, spec) in BLOCKS.items():
        spec = dict(spec)
        # "none" keeps every block out of the creative inventory. Commands can still use them.
        desc = {"identifier": f"backrooms:{name}", "menu_category": {"category": "none"}}
        if "states" in spec: desc["states"] = spec.pop("states")
        perms, comps = spec.pop("permutations", None), {**spec.pop("components"), **spec}
        comps |= {"minecraft:destructible_by_mining": False, "minecraft:destructible_by_explosion": False}
        block = {"description": desc, "components": comps}
        if perms: block["permutations"] = perms
        dump(BP / f"blocks/{name}.json", {"format_version": FORMAT, "minecraft:block": block})
    for name, bones in MODELS.items():
        dump(RP / f"models/blocks/{name}.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [{
            "description": {"identifier": f"geometry.backrooms_{name}", "texture_width": 256, "texture_height": 256,
                "visible_bounds_width": 3, "visible_bounds_height": 3, "visible_bounds_offset": [0, 0.5, 0]},
            "bones": [{"name": b, "pivot": [0, 0, 0], "cubes": cubes} for b, cubes in bones.items()]}]})
    dump(RP / "blocks.json", {"format_version": "1.21.40", **{f"backrooms:{k}": {"sound": v[1]} for k, v in BLOCKS.items()}})
