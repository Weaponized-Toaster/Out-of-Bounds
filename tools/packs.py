"""Reads the built packs the way the game does: block key -> list of textured boxes. Used by tests and preview."""
import json, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
load = lambda p: json.loads(Path(p).read_text(encoding="utf-8"))
FACES = ("east", "west", "up", "down", "south", "north")

def molang(expr, states):
    if isinstance(expr, bool): return expr
    code = re.sub(r"q\.block_state\('([^']+)'\)", lambda m: repr(states[m[1]]), expr)
    code = re.sub(r"!(?!=)", " not ", code.replace("&&", " and ").replace("||", " or "))
    code = re.sub(r"\btrue\b", "True", re.sub(r"\bfalse\b", "False", code))
    return bool(eval(code, {"__builtins__": {}}))

class Packs:
    def __init__(self, root=ROOT):
        self.blocks = {b["description"]["identifier"]: b for b in (load(p)["minecraft:block"] for p in (root / "BP/blocks").glob("*.json"))}
        self.models = {g["description"]["identifier"]: g for p in (root / "RP/models/blocks").glob("*.json") for g in load(p)["minecraft:geometry"]}
        self.textures = {k: v["textures"] for k, v in load(root / "RP/textures/terrain_texture.json")["texture_data"].items()}

    def resolve(self, key):
        """Block key from layout.js -> (block, states, final components). Unknown states or values raise."""
        name, _, rest = key.partition("|"); block = self.blocks[f"backrooms:{name}"]
        allowed = block["description"].get("states", {}); states = {k: v[0] for k, v in allowed.items()}
        for pair in filter(None, rest.split(",")):
            k, v = pair.split("="); k = f"backrooms:{k}"
            v = {"true": True, "false": False}.get(v, int(v) if v.isdigit() else v)
            assert any(v == a and type(v) is type(a) for a in allowed[k]), f"{key}: {v!r} not allowed"
            states[k] = v
        comps = dict(block["components"])
        for p in block.get("permutations", []):
            if molang(p["condition"], states): comps |= p["components"]
        return block, states, comps

    def boxes(self, key):
        """-> [(lo, hi, {face: (texture, u, v, du, dv)})] in block units, x east, z south."""
        _, states, comps = self.resolve(key); mats = comps["minecraft:material_instances"]; geo = comps["minecraft:geometry"]
        tex = lambda face, name=None: self.textures[(mats[name] if name else mats.get(face, mats["*"]))["texture"]].rsplit("/", 1)[1]
        if isinstance(geo, str):
            return [((0, 0, 0), (1, 1, 1), {f: (tex(f), 0, 0, 1, 1) for f in FACES})]
        out, show = [], geo.get("bone_visibility", {})
        for bone in self.models[geo["identifier"]]["bones"]:
            if not molang(show.get(bone["name"], True), states): continue
            for c in bone["cubes"]:
                c = {**c, "uv": dict(c["uv"])}
                (ox, oy, oz), (w, h, d) = c["origin"], c["size"]
                lo = ((8 - ox - w) / 16, oy / 16, (oz + 8) / 16)
                # The game turns textures on tops and undersides by half a turn (Blockbench's exporter turns them back).
                for f in {"up", "down"} & set(c["uv"]):
                    u = c["uv"][f]; c["uv"][f] = {**u, "uv": [p + q for p, q in zip(u["uv"], u["uv_size"])], "uv_size": [-q for q in u["uv_size"]]}
                out.append((lo, (lo[0] + w / 16, lo[1] + h / 16, lo[2] + d / 16), {
                    f: (tex(f, u.get("material_instance")), *(q / 256 for q in (*u["uv"], *u["uv_size"]))) for f, u in c["uv"].items()}))
        return out
