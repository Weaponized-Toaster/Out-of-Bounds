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
print(f"packs ok: {len(P.blocks)} blocks, {total} permutations, {len(P.textures)} materials at {sizes.pop()[0]}px, {len(keys)} kinds placed")
