"""Checks that everything the packs refer to exists, and that every block the layout can place is valid."""
import json, math, subprocess, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from PIL import Image
from packs import Packs, ROOT, load
P = Packs(); tex = ROOT / "RP/textures/blocks"

for f in [*ROOT.glob("BP/**/*.json"), *ROOT.glob("RP/**/*.json")]: load(f)
sizes, small = set(), set()
for key, path in P.textures.items():
    s = load(ROOT / f"RP/{path}.texture_set.json")["minecraft:texture_set"]
    for layer in (s["color"], s["heightmap"], s["metalness_emissive_roughness"]):
        if isinstance(layer, str): (small if "carpet_soaked" in path else sizes).add(Image.open(tex / f"{layer}.png").size)
        else: assert len(layer) == 3 and all(0 <= v <= 255 for v in layer)
assert len(sizes) == len(small) == 1, (sizes, small)

total = 0
for name, b in P.blocks.items():
    d = b["description"]; assert d["menu_category"] == {"category": "none"}, f"{name} would show in creative"
    states = d.get("states", {}); assert all(1 <= len(v) <= 16 for v in states.values()), name
    total += math.prod(len(v) for v in states.values())
    for comps in [b["components"], *(p["components"] for p in b.get("permutations", []))]:
        for m in comps.get("minecraft:material_instances", {}).values(): assert m["texture"] in P.textures
        g = comps.get("minecraft:geometry")
        if isinstance(g, dict):
            bones = {x["name"] for x in P.models[g["identifier"]]["bones"]}
            assert set(g.get("bone_visibility", {})) <= bones, name
assert total < 65536
for name, g in P.models.items():
    for bone in g["bones"]:
        for c in bone["cubes"]:
            assert all(v > 0 for v in c["size"]), (name, bone["name"])
            ends = list(zip(c["origin"], (o + s for o, s in zip(c["origin"], c["size"]))))
            assert all(-15 <= a - (8 if i == 1 else 0) and b - (8 if i == 1 else 0) <= 15 for i, (a, b) in enumerate(ends)), (name, "too big")
            for u in c["uv"].values(): assert all(-1e-6 <= min(a, a + b) and max(a, a + b) <= 256 + 1e-6 for a, b in zip(u["uv"], u["uv_size"])), (name, bone["name"], u)
lit = load(ROOT / "RP/local_lighting/local_lighting.json")["minecraft:local_light_settings"]
assert all("minecraft:light_emission" in P.blocks[k]["components"] for k in lit)
assert set(load(ROOT / "RP/blocks.json")) - {"format_version"} == set(P.blocks)

js = "import{chunkBoxes}from'./BP/scripts/layout.js';const k=new Set();for(const s of[1,77,9999])for(let x=-20;x<20;x++)for(let z=-20;z<20;z++)for(const b of chunkBoxes(s,x,z))k.add(b[6]);console.log(JSON.stringify([...k]))"
keys = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
keys.remove("air")
for k in keys: assert P.boxes(k) or "tile=missing" in k, f"{k} draws nothing"
packs = [json.loads((ROOT / p / "manifest.json").read_text(encoding="utf-8")) for p in ("BP", "RP")]
for one, other in (packs, packs[::-1]):
    assert {"uuid": other["header"]["uuid"], "version": other["header"]["version"]} in one["dependencies"], "each pack turns on the other"
sent = (ROOT / "BP/scripts/beams.js").read_text(encoding="utf-8")
for name in ("beam", "beam_own", "beam_spot", "beam_glare"):          # everything a particle asks for, the script sends
    text = (ROOT / f"RP/particles/{name}.json").read_text(encoding="utf-8"); line = next(l for l in sent.splitlines() if f'"backrooms:{name}"' in l)
    needs = {w.split(".", 1)[1].split()[0].strip('",') for w in text.split() if "variable." in w} - {"particle_age", "particle_lifetime"}
    needs = {n.rstrip(")") for n in needs} - {"particle_age", "particle_lifetime"}
    assert "light" in needs and "wide" in needs and all(n in line for n in needs), (name, needs)
defined = lambda f: {m.split(":")[0] for m in load(ROOT / f"RP/materials/{f}.material")["materials"]}
look = load(ROOT / "RP/particles/beam_light.json")["particle_effect"]["description"]["basic_render_parameters"]; assert look["material"] in defined("particles") and (ROOT / f"RP/{look['texture']}.png").exists()
for name in ("beam_light",):                       # models: everything one asks for is there
    look = load(ROOT / f"RP/entity/{name}.json")["minecraft:client_entity"]["description"]; assert set(look["materials"].values()) <= defined("entity") | {"entity_alphatest"}
    assert all((ROOT / f"RP/{t}.png").exists() for t in look["textures"].values()) and set(look["render_controllers"]) == set(load(ROOT / f"RP/render_controllers/{name}.json")["render_controllers"])
re_props = lambda t: [part.split('"')[1] for part in t.split("etProperty(")[1:]]
has = load(ROOT / "BP/entities/beam_light.json")["minecraft:entity"]["description"]["properties"]; walls = (ROOT / "BP/scripts/walls.js").read_text(encoding="utf-8")
for p in has.values(): assert {type(v) for v in (*p['range'], p['default'])} == {{'int': int, 'float': float}[p['type']]}, "the game wants 0.0, not 0"
assert all(f'"{p}"' in walls for p in has) and set(re_props(walls)) == set(has)
held = load(ROOT / "RP/attachables/flashlight.json")["minecraft:attachable"]["description"]; shape = load(ROOT / "RP/models/entity/flashlight.geo.json")["minecraft:geometry"][0]   # what is in the hand
assert held["identifier"] == load(ROOT / "BP/items/flashlight.json")["minecraft:item"]["description"]["identifier"] and held["geometry"]["default"] == shape["description"]["identifier"]
moves = load(ROOT / "RP/animations/flashlight.json")["animations"]; assert set(held["animations"].values()) == set(moves) and {k for a in held["scripts"]["animate"] for k in a} == set(held["animations"]) and len(moves) == 4
assert all(set(m["bones"]) == {b["name"] for b in shape["bones"]} for m in moves.values()); skin = Image.open(ROOT / f"RP/{held['textures']['default']}.png"); assert skin.size == (shape["description"]["texture_width"], shape["description"]["texture_height"])
assert all(0 <= min(a, a + d) and max(a, a + d) <= n for c in shape["bones"][0]["cubes"] for f in c["uv"].values() for a, d, n in zip(f["uv"], f["uv_size"], skin.size))
import blocks, logo, re   # the desk
assert len(blocks.FOLDERS) == len(logo.LABELS)
def corners(x, z, turn, w, d):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn)); return [(x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
def apart(one, other):                                                 # two rectangles that do not touch have a line between them
    for shape in (one, other):
        for (x0, z0), (x1, z1) in zip(shape, shape[1:] + shape[:1]):
            a, b = ([p[0] * (z1 - z0) - p[1] * (x1 - x0) for p in s] for s in (one, other))
            if max(a) <= min(b) or max(b) <= min(a): return True
    return False
lie = [(corners(x, z, a, *blocks.FOLDER), on) for x, z, a, on in blocks.FOLDERS]
for flat in [c for c, _ in lie] + [corners(x, z, a, 5.5, 7.2) for x, z, a in blocks.SHEETS]: assert all(max(abs(x), abs(z)) < 15.5 and abs(x) + abs(z) < 15.5 * math.sqrt(2) for x, z in flat), f"sticks out over the edge of the table: {flat}"
for n, (a, on) in enumerate(lie):
    for b, level in lie[:n]: assert on != level or apart(a, b), "two folders in the same place"

assert re.findall(r'\{ name: "([^"]+)", about', (ROOT / "BP/scripts/papers.js").read_text("utf8")) == list(logo.LABELS), "the folders are labelled as something else"
import desk   # its screens
script = (ROOT / "BP/scripts/papers.js").read_text("utf8"); screen = load(ROOT / "RP/ui/server_form.json"); raw = json.dumps(screen)
assert sorted(re.findall(r'"(backrooms_\w+:)"', script)) == sorted(set(re.findall(r"- '(backrooms_\w+:)'", raw))), "a screen for every kind of title"
for t in set(re.findall(r'"textures/ui/(backrooms_\w+)"', raw)): assert (ROOT / f"RP/textures/ui/{t}.png").exists(), t
for t in set(re.findall(r"@server_form\.(backrooms_\w+)|\"server_form\.(backrooms_\w+)", raw)): assert any(k.split("@")[0] == (t[0] or t[1]) for k in screen), t
wide = lambda text: sum({**dict.fromkeys("i.,:;!'|", 2), **dict.fromkeys("l", 3), **dict.fromkeys("It[] ", 4), **dict.fromkeys("fk()<>", 5)}.get(c, 6) for c in text)
for n, part in enumerate(script.split("{ name: ")[1:]):
    for k, name in enumerate(re.findall(r'^    \["([^"]+)", "', part, re.M)): assert wide(name if n == 4 else f"{n}-A  {name}") <= desk.ROW[0] - 8, f"{name}: too long for its row"
spots = [(x * desk.UNIT, z * desk.UNIT) for x, z, *_ in blocks.FOLDERS]
for i, a in enumerate(spots):
    for b in spots[:i]: assert abs(a[0] - b[0]) >= desk.HIT[0] or abs(a[1] - b[1]) >= desk.HIT[1], "two folders answer to the same click"
print(f"packs ok: {len(P.blocks)} blocks, {total} permutations, {len(P.textures)} materials at {sizes.pop()[0]}px, {len(keys)} kinds placed")
