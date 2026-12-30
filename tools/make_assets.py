"""Generates every texture, model, block, sound and JSON file that is mechanical. Re-run any time."""
import json, math, shutil, subprocess, sys, uuid, wave
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
import blocks, textures
import desk, flashlight as torch, logo
from textures import TINTS

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / "BP", ROOT / "RP"
rng = np.random.default_rng(41)

def dump(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")

# ---------- textures and blocks ----------
names = textures.build(RP / "textures/blocks")
blocks.build(dump, BP, RP)
for pack in (RP, BP):
    shutil.copyfile(Path(__file__).parent / "icons/6_photo.png", pack / "pack_icon.png")     # made by icons.py
dump(RP / "textures/terrain_texture.json", {
    "resource_pack_name": "backrooms", "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4,
    "texture_data": {f"backrooms_{t}": {"textures": f"textures/blocks/{t}"} for t in names}})
(RP / "texts").mkdir(exist_ok=True)
(RP / "texts/en_US.lang").write_text("".join(f"tile.backrooms:{k}.name={v[0]}\n" for k, v in blocks.BLOCKS.items()) + "item.backrooms:almond_water=Almond Water\nitem.backrooms:flashlight=Flashlight\nitem.backrooms:batteries=Batteries\n", encoding="utf-8")
dump(RP / "texts/languages.json", ["en_US"])

# ---------- things to find ----------
def icon(size=64, k=8):
    """The same plain bottle as the block, drawn from the front."""
    im = Image.new("RGBA", (size * k, size * k)); d = ImageDraw.Draw(im); u = size * k / 64
    def tube(x0, y0, x1, y1, dark, light, r=2):
        m = Image.new("L", im.size); ImageDraw.Draw(m).rounded_rectangle([x0 * u, y0 * u, x1 * u, y1 * u], r * u, fill=255)
        t = np.clip((np.arange(size * k) / u - x0) / (x1 - x0), 0, 1); s = np.clip(np.exp(-((t - .3) / .2) ** 2) + .35 * np.exp(-((t - .85) / .1) ** 2), 0, 1)[:, None]
        row = np.array(dark) * (1 - s) + np.array(light) * s; im.paste(Image.fromarray(np.broadcast_to(row, (size * k, size * k, 3)).astype("uint8")), (0, 0), m)
    tube(17, 15, 47, 62, (84, 88, 90), (222, 226, 226), 5); tube(23, 9, 41, 17, (70, 74, 76), (206, 210, 210)); tube(25, 1, 39, 10, (120, 116, 104), (240, 236, 222))
    return im.resize((size, size), Image.LANCZOS)
def tubes(parts, angle, size=64, k=8):
    """Round metal things, drawn upright as (x0, y0, x1, y1, dark, light, corner), then turned."""
    im = Image.new("RGBA", (size * k, size * k)); u = size * k / 64
    for x0, y0, x1, y1, dark, light, r in parts:
        m = Image.new("L", im.size); ImageDraw.Draw(m).rounded_rectangle([x0 * u, y0 * u, x1 * u, y1 * u], r * u, fill=255)
        t = np.clip((np.arange(size * k) / u - x0) / (x1 - x0), 0, 1); s = np.clip(np.exp(-((t - .3) / .2) ** 2) + .35 * np.exp(-((t - .85) / .1) ** 2), 0, 1)[:, None]
        row = np.array(dark) * (1 - s) + np.array(light) * s; im.paste(Image.fromarray(np.broadcast_to(row, (size * k, size * k, 3)).astype("uint8")), (0, 0), m)
    return im.rotate(angle, Image.BICUBIC).resize((size, size), Image.LANCZOS)
STEEL, BLACK, BRASS = ((96, 100, 102), (222, 226, 226)), ((22, 23, 25), (92, 96, 100)), ((150, 104, 40), (246, 208, 128))
def flashlight():
    """An ordinary one: black, a wide head, a ring of bare metal."""
    grip = [(26.5, y, 37.5, y + 1.6, (10, 10, 11), (48, 50, 52), .4) for y in range(34, 52, 4)]
    return tubes([(22, 1, 42, 5, (196, 186, 150), (255, 252, 232), 1.5), (20, 3, 44, 15, *BLACK, 2), (23, 14, 41, 20, *BLACK, 1.5), (25, 19, 39, 22, *STEEL, .6),
                  (26, 21, 38, 60, *BLACK, 2), *grip, (30, 25, 34, 30, (150, 104, 40), (246, 208, 128), 1), (25, 56, 39, 62, *STEEL, 1.5)], -45)
def batteries():
    """Two, side by side, without a brand."""
    one = lambda x, y: [(x + 6, y, x + 12, y + 5, *STEEL, 1), (x, y + 4, x + 18, y + 48, *BLACK, 2), (x, y + 4, x + 18, y + 17, *BRASS, 2)]
    return tubes([*one(12, 6), *one(34, 10)], -14)
(RP / "textures/items").mkdir(exist_ok=True); flashlight().save(RP / "textures/items/flashlight.png"); batteries().save(RP / "textures/items/batteries.png"); icon().save(RP / "textures/items/almond_water.png")
dump(RP / "textures/item_texture.json", {"resource_pack_name": "backrooms", "texture_name": "atlas.items",
    "texture_data": {f"backrooms_{t}": {"textures": f"textures/items/{t}"} for t in ("almond_water", "flashlight", "batteries")}})
dump(BP / "items/almond_water.json", {"format_version": "1.21.90", "minecraft:item": {
    "description": {"identifier": "backrooms:almond_water", "menu_category": {"category": "none", "is_hidden_in_commands": False}},
    "components": {"minecraft:icon": "backrooms_almond_water", "minecraft:display_name": {"value": "item.backrooms:almond_water"}, "minecraft:max_stack_size": 16,
        "minecraft:food": {"nutrition": 8, "saturation_modifier": .8, "can_always_eat": True}, "minecraft:use_animation": "drink",
        "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": .35}}}})
def item(name, **components):
    dump(BP / f"items/{name}.json", {"format_version": "1.21.90", "minecraft:item": {
        "description": {"identifier": f"backrooms:{name}", "menu_category": {"category": "none", "is_hidden_in_commands": False}},
        "components": {"minecraft:icon": f"backrooms_{name}", "minecraft:display_name": {"value": f"item.backrooms:{name}"}, **{f"minecraft:{k}": v for k, v in components.items()}}}})
# Its durability is the charge in its batteries. How long a point lasts is in flashlight.js.
item("flashlight", max_stack_size=1, durability={"max_durability": 120}, hand_equipped=True, allow_off_hand=True)
item("batteries", max_stack_size=16)
# In the hand it is a real thing: see flashlight.py. In the inventory and on the floor it stays the drawing.
for folder in ("attachables", "animations", "models/entity", "textures/entity"): (RP / folder).mkdir(parents=True, exist_ok=True)
for part, picture in zip(("", "_mer"), torch.textures()): picture.save(RP / f"textures/entity/backrooms_flashlight{part}.png")
dump(RP / "textures/entity/backrooms_flashlight.texture_set.json", {"format_version": "1.16.100", "minecraft:texture_set": {"color": "backrooms_flashlight", "metalness_emissive_roughness": "backrooms_flashlight_mer"}})
dump(RP / "models/entity/flashlight.geo.json", torch.geometry())
dump(RP / "animations/flashlight.json", {"format_version": "1.8.0", "animations": {f"animation.backrooms.flashlight.{n}": {"loop": True, "bones": {"flashlight": {"position": p, "rotation": r}}} for n, (p, r) in torch.POSES.items()}})
dump(RP / "attachables/flashlight.json", {"format_version": "1.10.0", "minecraft:attachable": {"description": {"identifier": "backrooms:flashlight",
    "materials": {"default": "entity_alphatest", "enchanted": "entity_alphatest_glint"}, "textures": {"default": "textures/entity/backrooms_flashlight", "enchanted": "textures/misc/enchanted_item_glint"},
    "geometry": {"default": "geometry.backrooms_flashlight"}, "animations": {n: f"animation.backrooms.flashlight.{n}" for n in torch.POSES},
    "scripts": {"animate": [{n: f"{'' if n.startswith('first') else '!'}c.is_first_person && c.item_slot == '{'main' if n.endswith('main') else 'off'}_hand'"} for n in torch.POSES]},
    "render_controllers": ["controller.render.item_default"]}}})
# Everything it takes can be in a crate, and it fits in the hands: someone who is already lost can still make one. Batteries, nobody can.
dump(BP / "recipes/flashlight.json", {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
    "description": {"identifier": "backrooms:flashlight"}, "tags": ["crafting_table"], "unlock": [{"item": "minecraft:iron_ingot"}, {"item": "backrooms:batteries"}],
    "ingredients": [{"item": "minecraft:iron_ingot"}, {"item": "minecraft:iron_ingot"}, {"item": "minecraft:redstone"}, {"item": "minecraft:torch"}],
    "result": {"item": "backrooms:flashlight"}}})
# What people were carrying when it happened to them. Mostly ordinary; now and then, what they went mining for.
def pool(rolls, **entries):
    out = []
    for name, (weight, *more) in entries.items():
        e = {"type": "item", "name": ("backrooms:" if name in ("almond_water", "flashlight", "batteries") else "minecraft:") + name, "weight": weight, "functions": []}
        for m in more:
            if isinstance(m, tuple): e["functions"].append({"function": "set_count", "count": {"min": m[0], "max": m[1]}})
            elif m == "worn": e["functions"].append({"function": "set_damage", "damage": {"min": .15, "max": .7}})
            else: e["functions"].append({"function": "enchant_with_levels", "levels": {"min": m, "max": m + 12}, "treasure": True})
        if not e["functions"]: del e["functions"]
        out.append(e)
    return {"rolls": rolls if isinstance(rolls, int) else {"min": rolls[0], "max": rolls[1]}, "entries": out}
dump(BP / "loot_tables/backrooms/crate.json", {"pools": [
    pool((2, 3), bread=(14, (2, 5)), torch=(12, (4, 12)), coal=(10, (3, 9)), cooked_beef=(10, (1, 4)), almond_water=(12, (1, 2)), batteries=(14, (1, 2)), leather=(5, (1, 4)), string=(5, (2, 6)), paper=(5, (1, 5)), compass=(4,), clock=(4,), spyglass=(3,)),
    pool((1, 2), iron_ingot=(20, (3, 9)), gold_ingot=(12, (2, 7)), redstone=(8, (4, 12)), lapis_lazuli=(8, (3, 9)), emerald=(8, (1, 5)), flashlight=(14,), ender_pearl=(6, (1, 3)), name_tag=(6,), iron_pickaxe=(7, "worn", 8), iron_sword=(6, "worn", 8), iron_boots=(5, "worn", 8), leather_chestplate=(4, "worn")),
    pool(1, diamond=(30, (1, 4)), book=(26, 18), golden_apple=(16, (1, 2)), experience_bottle=(14, (3, 9)), diamond_pickaxe=(7, "worn", 16), diamond_chestplate=(5, "worn", 16), music_disc_13=(5,), music_disc_wait=(5,), netherite_scrap=(5,), totem_of_undying=(3,), enchanted_golden_apple=(2,)) ]})

# ---------- air ----------
# id: (fog start, end, colour, haze density). Open areas see further, through thicker air.
for fog_id, (start, end, colour, haze) in {"level_0": (10.0, 46.0, "#8C7F4A", .12), "level_0_open": (16.0, 60.0, "#968A58", .2),
                                           "level_0_dark": (1.0, 15.0, "#000000", .02), "level_0_beam": (3.0, 18.0, "#000000", .02),   # as far as the beam reaches, and no further
                                           # Clear for the first 18 blocks, so that looking down a hole shows only black.
                                           "level_0_holes": (18.0, 60.0, "#7D7143", .05)}.items():
    fog = {"fog_start": start, "fog_end": end, "fog_color": colour, "render_distance_type": "fixed"}
    dump(RP / f"fogs/{fog_id}.json", {"format_version": "1.21.90", "minecraft:fog_settings": {
        "description": {"identifier": f"backrooms:{fog_id}"}, "distance": {"air": fog, "weather": fog},
        "volumetric": {
            "density": {m: {"max_density": haze, "uniform": True} for m in ("air", "weather")},
            "media_coefficients": {"air": {"scattering": [0.05, 0.047, 0.036], "absorption": [0.01, 0.01, 0.01]}},
            "henyey_greenstein_g": {"air": {"henyey_greenstein_g": 0.3}}}}})
# Dust: lit by the room, so it only shows up where there is light to catch it.
dump(RP / "particles/dust.json", {"format_version": "1.10.0", "particle_effect": {
    "description": {"identifier": "backrooms:dust", "basic_render_parameters": {
        "material": "particles_blend", "texture": "textures/particle/backrooms_mote"}},
    "components": {
        "minecraft:emitter_rate_steady": {"spawn_rate": 16, "max_particles": 60},
        "minecraft:emitter_lifetime_once": {"active_time": 2},
        "minecraft:emitter_shape_box": {"offset": [0, 0, 0], "half_dimensions": [8, 1.9, 8],
            "direction": ["math.random(-1, 1)", "math.random(-0.6, 0.3)", "math.random(-1, 1)"]},
        "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(5, 9)"},
        "minecraft:particle_initial_speed": "math.random(0.02, 0.09)",
        "minecraft:particle_motion_dynamic": {"linear_acceleration": [
            "0.02 * math.sin(variable.particle_age * 50 + variable.particle_random_1 * 360)", -0.003,
            "0.02 * math.cos(variable.particle_age * 40 + variable.particle_random_2 * 360)"]},
        "minecraft:particle_appearance_billboard": {
            "size": ["0.006 + 0.008 * variable.particle_random_3", "0.006 + 0.008 * variable.particle_random_3"],
            "facing_camera_mode": "rotate_xyz", "uv": {"texture_width": 32, "texture_height": 32, "uv": [0, 0], "uv_size": [32, 32]}},
        "minecraft:particle_appearance_tinting": {"color": [1, 0.96, 0.84,
            "0.55 * math.sin(180 * variable.particle_age / variable.particle_lifetime)"]},
        "minecraft:particle_appearance_lighting": {}}}})

# A sliver of wallpaper, in front of the wall it belongs to, for a frame or three.
dump(RP / "particles/sliver.json", {"format_version": "1.10.0", "particle_effect": {
    "description": {"identifier": "backrooms:sliver", "basic_render_parameters": {
        "material": "particles_alpha", "texture": "textures/particle/backrooms_sliver"}},
    "components": {
        "minecraft:emitter_rate_instant": {"num_particles": 1},
        "minecraft:emitter_lifetime_once": {"active_time": 0.1},
        "minecraft:emitter_shape_point": {},
        "minecraft:particle_lifetime_expression": {"max_lifetime": "math.random(0.05, 0.2)"},
        "minecraft:particle_initial_speed": 0,
        "minecraft:particle_appearance_billboard": {
            "size": ["0.06 + 0.24 * variable.particle_random_1", "0.008 + 0.03 * variable.particle_random_2"],
            "facing_camera_mode": "rotate_y", "uv": {"texture_width": 128, "texture_height": 128,
                "uv": ["math.floor(variable.particle_random_3 * 64)", "math.floor(variable.particle_random_4 * 112)"], "uv_size": [64, 10]}},
        "minecraft:particle_appearance_lighting": {}}}})

# ---------- the beam of a flashlight ----------
# Drawn by beams.js: light added to what is behind it. Each particle fades in and out over a few ticks, and since a
# new one comes every tick, they always add up to the same brightness: sin2 at four even steps is 2, and at three 1.5.
def light(a): im = np.full((*a.shape, 4), 255, "uint8"); im[..., 3] = (a * 255 + np.random.default_rng(4).uniform(-.5, .5, a.shape)).round().clip(0, 255) * (a > 0); return Image.fromarray(im)
v, u = np.mgrid[0:512, 0:1024]; u = (u + .5) / 1024; v = np.abs((v + .5) / 256 - 1)        # the lamp is on the left, and the cone opens to the right
cone = np.clip(1 - (v / (.03 + .95 * u)) ** 2, 0, 1) ** 1.5 * (.25 + .75 * (1 - u) ** 2) * np.clip((1 - u) / .25, 0, 1) * np.clip(u / .02, 0, 1)
# From behind the lamp, the near end is right in your face and the far end lies on top of the spot: so yours is faint at both.
rise = np.clip((u - .05) / .4, 0, 1); own = np.clip(1 - (v / (.03 + .95 * u)) ** 2, 0, 1) ** 2 * rise * rise * (3 - 2 * rise) * (1 - u) ** 1.5 * 1.6
v, u = np.mgrid[0:512, 0:512]; r = np.hypot(u - 255.5, v - 255.5) / 256
spot = .45 * np.clip(1 - r / .6, 0, 1) + .55 * np.clip((1 - r) / .3, 0, 1) ** 1.5; glare = np.clip(1 - r, 0, 1) ** 3 + .8 * np.clip(1 - r / .18, 0, 1)
for name, a, strength, size, facing, aim in (("beam", cone, .50, ["variable.len", "variable.wide"], "lookat_direction", True),
                                             ("beam_own", own, .50, ["variable.len", "variable.wide"], "lookat_direction", True),
                                             ("beam_spot", spot, .60, ["variable.wide", "variable.wide"], "direction_z", True),
                                             ("beam_glare", glare.clip(0, 1), 1, ["variable.wide", "variable.wide"], "lookat_xyz", False)):
    light(a).save(RP / f"textures/particle/backrooms_{name}.png"); h, w = a.shape
    way = {"direction": {"mode": "custom", "custom_direction": ["variable.dx", "variable.dy", "variable.dz"]}} if aim else {}
    dump(RP / f"particles/{name}.json", {"format_version": "1.10.0", "particle_effect": {
        "description": {"identifier": f"backrooms:{name}", "basic_render_parameters": {"material": "particles_add", "texture": f"textures/particle/backrooms_{name}"}},
        "components": {
            "minecraft:emitter_rate_instant": {"num_particles": 1}, "minecraft:emitter_lifetime_once": {"active_time": 0.2}, "minecraft:emitter_shape_point": {},
            "minecraft:particle_lifetime_expression": {"max_lifetime": "variable.life"}, "minecraft:particle_initial_speed": 0,
            "minecraft:particle_appearance_billboard": {"size": size, "facing_camera_mode": facing, **way,
                "uv": {"texture_width": w, "texture_height": h, "uv": [0, 0], "uv_size": [w, h]}},
            "minecraft:particle_appearance_tinting": {"color": [1, 0.95, 0.82, f"{strength / 2} * variable.light * (1 - math.cos(360 * variable.particle_age / variable.particle_lifetime)) / 2"]}}}})
# The same circle once more, to light up the wall itself: these multiply what is behind them. Bedrock has no such material, so
# it is ours. (DestColor with One would be simpler, but particles do not support that pair: they come out as solid squares.)
# It is times twice the colour, so mid-grey changes nothing. Vibrant Visuals ignores it, and beams.js does not use it there.
dump(RP / "materials/particles.material", {"materials": {"version": "1.0.0",
    "backrooms_double:particles_blend": {"blendSrc": "DestColor", "blendDst": "SourceColor"}}})
disc = np.clip((1 - r) / .55, 0, 1) ** 1.2; small = disc.reshape(256, 2, 256, 2).mean((1, 3))
effect = json.loads((RP / "particles/beam_spot.json").read_text(encoding="utf-8")); e = effect["particle_effect"]; c = e["components"]
e["description"] = {"identifier": f"backrooms:beam_light", "basic_render_parameters": {
    "material": "backrooms_double", "texture": f"textures/particle/backrooms_beam_light"}}
c["minecraft:emitter_rate_instant"] = {"num_particles": "variable.layers"}
# a colour cannot fade it to grey, so the fading is drawn: 16 frames, 4 by 4
im = np.full((1024, 1024, 4), 255, "uint8")
for k in range(16):
    x, y = k % 4 * 256, k // 4 * 256; im[y:y + 256, x:x + 256, :3] = (128 + 127 * small * (1 - math.cos(2 * math.pi * (k + .5) / 16)) / 2).round()[..., None]
frame = "math.min(15, math.floor(16 * variable.particle_age / variable.particle_lifetime))"
c["minecraft:particle_appearance_billboard"]["uv"] = {"texture_width": 1024, "texture_height": 1024,
    "uv": [f"256 * math.mod({frame}, 4)", f"256 * math.floor({frame} / 4)"], "uv_size": [256, 256]}
c["minecraft:particle_appearance_tinting"] = {"color": [1, 1, 1, 1]}
Image.fromarray(im).save(RP / f"textures/particle/backrooms_beam_light.png"); dump(RP / f"particles/beam_light.json", effect)

# For Vibrant Visuals the same thing is a model (walls.js), 2 blocks wide, along each of the three axes. What is behind it gets
# multiplied by how bright it is. Two things decide that. The overlay colour is the same everywhere, and has to be what changes
# nothing: 4, as white itself is too dark. On top of that comes the glow, the emissive part of the texture
# set: at full strength about 24 times as much. It holds the shape of the beam, one picture for each strength. There are two
# layers, as one is not strong enough. It is made of strips that form a circle, so that there are no corners to see.
dump(RP / "materials/entity.material", {"materials": {"version": "1.0.0", "backrooms_double:entity_alphablend": {"blendSrc": "DestColor", "blendDst": "SourceColor"}}})
(RP / "textures/entity").mkdir(exist_ok=True)
noise = np.random.default_rng(1).random((512, 512))      # hides the steps between the few levels of glow there are
for n in range(1, 11):
    total = 1 + (0.8 * 2 ** n - 1) * disc ** 1.3; name = f"backrooms_beam_light_{n}"
    glow = np.clip((np.sqrt(total) - 1) / 24, 0, 1) * 255
    im = np.zeros((512, 512, 3), "uint8"); im[..., 1] = np.clip(np.floor(glow + noise * (disc > 0)), 0, 255); im[..., 2] = 255; Image.fromarray(im).save(RP / f"textures/entity/{name}_mer.png")
    Image.new("RGBA", (512, 512), (255,) * 4).save(RP / f"textures/entity/{name}.png")
    dump(RP / f"textures/entity/{name}.texture_set.json", {"format_version": "1.16.100", "minecraft:texture_set": {"color": name, "metalness_emissive_roughness": f"{name}_mer"}})
# Around a corner the circle is folded, and only the part in front of the corner may be there: the rest would come out on the
# other side of a doorway, and where two of them overlap they multiply each other. The same goes for where a wall ends. So there
# are shapes that stop somewhere: for each plane, along either of its directions, either way, at 31 places. walls.js picks one by number (see shape there).
RUNS = {"east": ((2, -1), (1, -1)), "west": ((2, 1), (1, -1)), "up": ((0, 1), (2, -1)), "down": ((0, 1), (2, 1)), "north": ((0, 1), (1, -1)), "south": ((0, -1), (1, -1))}
def strips(plane, cut, way, level):
    other = 3 - plane - cut
    for k in range(level, 16):
        low = k if way > 0 else -k - 1; half = round(math.sqrt(256 - (k + .5) ** 2), 3)
        origin, size = [0, 0, 0], [0, 0, 0]
        origin[cut], size[cut], origin[other], size[other] = low, 1, -half, 2 * half
        sides = {}
        for face in (("east", "west"), ("up", "down"), ("north", "south"))[plane]:
            uv = {"uv": [], "uv_size": []}
            for axis, sign in RUNS[face]:       # the picture's left to right, then its top to bottom
                near = origin[axis] if sign > 0 else -origin[axis] - size[axis]; uv["uv"].append((16 + near) * 16); uv["uv_size"].append(size[axis] * 16)
            sides[face] = uv
        yield {"origin": origin, "size": size, "uv": sides}
SHAPES = [(plane, None, 0, 0) for plane in range(3)] + [(plane, cut, way, level) for plane in range(3) for cut in range(3) if cut != plane for way in (1, -1) for level in range(-15, 16)]
def shape(plane, cut, way, level):
    if cut is None: cut = 2 if plane == 1 else 1; return [*strips(plane, cut, 1, 0), *strips(plane, cut, -1, 0)]
    return list(strips(plane, cut, way, level))
(RP / "models/entity/beam_light.geo.json").write_text(json.dumps({"format_version": "1.12.0", "minecraft:geometry": [{"description": {"identifier": f"geometry.backrooms_beam_light_{n}",
    "texture_width": 512, "texture_height": 512, "visible_bounds_width": 24, "visible_bounds_height": 24, "visible_bounds_offset": [0, 0, 0]},
    "bones": [{"name": "all", "pivot": [0, 0, 0], "cubes": shape(*which) * 2}]} for n, which in enumerate(SHAPES)]}, separators=(",", ":")), encoding="utf-8")
dump(RP / "animations/beam_light.json", {"format_version": "1.8.0", "animations": {"animation.backrooms.beam_light": {"loop": True, "bones": {"all": {"scale": "q.property('backrooms:wide')"}}}}})
dump(RP / "render_controllers/beam_light.json", {"format_version": "1.8.0", "render_controllers": {"controller.render.backrooms_beam_light": {
    "arrays": {"textures": {"Array.strengths": [f"Texture.strength{n}" for n in range(1, 11)]}, "geometries": {"Array.shapes": [f"Geometry.shape{n}" for n in range(len(SHAPES))]}},
    "geometry": "Array.shapes[q.property('backrooms:shape')]", "materials": [{"*": "Material.default"}], "textures": ["Array.strengths[q.property('backrooms:power') - 1]"], "ignore_lighting": True,
    "overlay_color": {"r": 4.0, "g": 4.0, "b": 4.0, "a": 1.0},
    "part_visibility": [{"all": "q.property('backrooms:power') > 0"}]}}})
dump(RP / "entity/beam_light.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "backrooms:beam_light",
    "materials": {"default": "backrooms_double"}, "textures": {f"strength{n}": f"textures/entity/backrooms_beam_light_{n}" for n in range(1, 11)}, "geometry": {f"shape{n}": f"geometry.backrooms_beam_light_{n}" for n in range(len(SHAPES))},
    "animations": {"size": "animation.backrooms.beam_light"}, "scripts": {"animate": ["size"]}, "render_controllers": ["controller.render.backrooms_beam_light"]}}})
# Nothing can touch it, hit it or be stopped by it, and it is never saved. What you click on is what is behind it.
# It lies against walls and, around corners, in them: it must not suffocate there. If anything ever does hurt it, nobody hears.
dump(RP / "sounds.json", {"entity_sounds": {"entities": {"backrooms:beam_light": {"volume": 0.0, "pitch": 1.0, "events": {"hurt": "", "death": "", "ambient": ""}}}}})
ghost = {"minecraft:breathable": {"breathes_air": True, "breathes_water": True, "breathes_lava": True, "breathes_solids": True}, "minecraft:fire_immune": {}, "minecraft:physics": {"has_gravity": False, "has_collision": False}, "minecraft:collision_box": {"width": 0, "height": 0}, "minecraft:transient": {},
    "minecraft:custom_hit_test": {"hitboxes": [{"pivot": [0, -100, 0], "width": 0, "height": 0}]},
    "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}, "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]}}
number = lambda kind, top, start: {"type": kind, "range": [type(top)(0), top],     # one 0 instead of 0.0, and the game drops them all
    "default": start, "client_sync": True}
dump(BP / "entities/beam_light.json", {"format_version": "1.21.0", "minecraft:entity": {"description": {"identifier": "backrooms:beam_light", "is_spawnable": False, "is_summonable": True,
    "properties": {"backrooms:shape": number("int", len(SHAPES) - 1, 0), "backrooms:power": number("int", 10, 0), "backrooms:wide": number("float", 10.0, 0.0)}}, "components": ghost}})

# ---------- Vibrant Visuals ----------
# Only these blocks are real light sources. backrooms:light_panel is the other half of
# each fixture: it glows but casts nothing, which halves the cost of every ceiling light.
dump(RP / "local_lighting/local_lighting.json", {"format_version": "1.21.120", "minecraft:local_light_settings": {
    f"backrooms:{name}": {"light_color": TINTS[t][2], "light_type": "point_light"} for name, t in blocks.LAMPS.items()}})
dump(RP / "shadows/global.json", {"format_version": "1.21.80",
    "minecraft:shadow_settings": {"shadow_style": "soft_shadows", "texel_size": 256}})

# ---------- sounds ----------
SR = 44100
def ogg(name, s, peak):
    s = s / np.abs(s).max() * peak
    tmp = ROOT / f"{name}.tmp.wav"
    with wave.open(str(tmp), "wb") as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((s * 32767).astype("<i2").tobytes())
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(tmp), "-c:a", "libvorbis", "-q:a", "5", "-fflags", "+bitexact", "-flags:a", "+bitexact",
                    str(RP / f"sounds/backrooms/{name}.ogg")], check=True)
    tmp.unlink()
def noise(n, lo, hi):                    # band noise via FFT: periodic, so it loops cleanly
    f = np.fft.rfftfreq(n, 1 / SR); sp = np.zeros(len(f), complex)
    m = (f > lo) & (f < hi); sp[m] = np.exp(2j * np.pi * rng.random(m.sum()))
    s = np.fft.irfft(sp, n); return s / np.abs(s).max()
n = SR * 12; x = np.arange(n) / SR
hum = sum(a * np.sin(2 * np.pi * h * x + p) for h, a, p in
          [(60, .5, 0), (120, 1, .4), (240, .45, 1), (360, .3, 2), (600, .14, .7), (1080, .06, 3)])
hum *= 1 + .12 * np.sin(2 * np.pi * x / 6) + .06 * np.sin(2 * np.pi * x / 4)
ogg("hum", hum + .35 * noise(n, 80, 500) + .12 * noise(n, 3000, 7000), .5)
n = SR * 3; x = np.arange(n) / SR
ogg("thud", sum(g * np.where(x >= t0, np.exp(-(x - t0) * 9), 0) * np.sin(2 * np.pi * 52 * np.maximum(x - t0, 0))
    for t0, g in ((.02, 1), (.5, .6), (.86, .8))) + .1 * noise(n, 60, 200) * np.exp(-x * 2), .8)
n = int(SR * 1.2); x = np.arange(n) / SR
ogg("tick", np.sign(np.sin(2 * np.pi * 120 * x)) * noise(n, 1500, 8000) * (np.sin(2 * np.pi * 9 * x) > .2) * np.exp(-x * 3), .5)
n = int(SR * 2.4); x = np.arange(n) / SR
ogg("slip", noise(n, 40, 900) * np.minimum(x / 1.4, 1) ** 2 * np.minimum((2.4 - x) / .5, 1)
    + .8 * np.sin(2 * np.pi * (150 * x - 26 * x ** 2)) * np.minimum((2.4 - x) / .5, 1), .8)
# Piano, for the Manila Room: our own slow, sourceless loop. Notes ring on across the join.
beat = .82; bars = [(41, 57, 60, 64, 67), (36, 55, 60, 64, 71), (38, 57, 60, 65, 69), (43, 55, 59, 62, 69),
                    (45, 55, 60, 64, 67), (41, 57, 60, 65, 72), (38, 53, 57, 60, 65), (43, 55, 58, 62, 67)]
n = int(SR * beat * 4 * len(bars)); piano = np.zeros(n)
def key(note, start, loud):
    f, length = 440 * 2 ** ((note - 69) / 12), SR * 6; x = np.arange(length) / SR
    s = sum(np.sin(2 * np.pi * f * h * math.sqrt(1 + .0004 * h * h) * x + h) * np.exp(-x * (.55 + .42 * h) * (f / 260) ** .5) / h ** 1.7 for h in range(1, 9))
    s = s * np.minimum(x / .006, 1) * np.minimum((6 - x) / .5, 1) * loud
    np.add.at(piano, (int(start * SR) + np.arange(length)) % n, s)
for b, (low, *chord) in enumerate(bars):
    t = b * 4 * beat
    key(low, t, .8); key(low + 12, t + 2 * beat + rng.normal(0, .012), .3)
    for k, step in enumerate((0, 1, 2, 3, 2, 1) if b % 2 else (0, 1, 2, 3)):
        key(chord[step], t + (.5 + k * (.5 if b % 2 else .75)) * beat + rng.normal(0, .014), rng.uniform(.34, .5))
    if b % 2 == 0: key(chord[-1] + 12, t + 3.1 * beat, .22)
echo = np.fft.rfft(piano)                                     # a room around it, wrapped so the loop stays seamless
tail = rng.normal(size=n) * np.exp(-np.arange(n) / SR * 2.6) * (np.arange(n) < SR * 3); tail /= np.sqrt((tail ** 2).sum())
wet = np.fft.irfft(echo * np.fft.rfft(tail) * (np.fft.rfftfreq(n, 1 / SR) < 2600), n)
ogg("piano", piano + .5 * wet, .6)
# Steps and dragging in the falling scene are cut from recordings in tools/sounds (see CREDITS.md).
def clip(name, start, length, lo, hi, fade_in=.02, fade_out=.1):
    """Seconds start to start + length of a recording, only between lo and hi Hz, faded at both ends, peak 1."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(ROOT / f"tools/sounds/{name}.mp3"), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], check=True, capture_output=True).stdout
    s = np.frombuffer(raw, "<f4").astype(float)
    f = np.fft.rfftfreq(len(s), 1 / SR)
    s = np.fft.irfft(np.fft.rfft(s) / np.sqrt(1 + (lo / np.maximum(f, .01)) ** 8) / np.sqrt(1 + (f / hi) ** 4), len(s))
    s = s[int(start * SR):int((start + length) * SR)]; x = np.arange(len(s)) / SR
    s = s * np.clip(x / fade_in, 0, 1) * np.clip((x[-1] - x) / fade_out, 0, 1)
    return s / np.abs(s).max()
def place(track, s, at, loud):
    i = int(at * SR); track[i:i + len(s)] += s[:len(track) - i] * loud
# Falling: air rushing past, faster and faster, until the script cuts it dead. Our own: noise through a band that
# climbs and gusts as the fall goes on, under it a buffeting in the ears, and in it a thin whistle.
def wind(seconds):
    n, size, hop = int(SR * seconds), 2048, 512; raw = rng.normal(size=n + size); out = np.zeros(n + size)
    f, w = np.maximum(np.fft.rfftfreq(size, 1 / SR), 1), np.hanning(size); steps = range(0, n, hop)
    drift = lambda every: np.interp(np.arange(len(steps)) * hop / SR, np.arange(0, seconds + 2 * every, every), rng.normal(size=int(seconds / every) + 3)[:len(np.arange(0, seconds + 2 * every, every))])
    gust, pitch, flutter = drift(.45), drift(.7), drift(.09)
    for k, i in enumerate(steps):
        speed = min(i / SR / 3.4, 1) ** .8; mid = (260 + 420 * speed) * 2 ** (.22 * pitch[k])
        shape = np.exp(-(np.log2(f / mid) / 1.05) ** 2) + 1.15 * np.exp(-(np.log2(f / 130) / .8) ** 2) * (1 + .35 * flutter[k]) + .1 * speed * np.exp(-(np.log2(f / 2600) / 1) ** 2)
        shape = shape + .55 * speed * np.exp(-(np.log2(f / (mid * 1.9)) / .07) ** 2)
        shape /= np.sqrt((shape ** 2).sum())
        out[i:i + size] += np.fft.irfft(np.fft.rfft(raw[i:i + size] * w) * shape, size) * w * (.42 + .58 * speed) * (1 + .14 * gust[k])
    x = np.arange(n) / SR; return out[:n] * np.clip(x / .12, 0, 1) * np.clip((x[-1] - x) / .4, 0, 1)
s = wind(5.2); s /= np.sqrt((s ** 2).mean()) * 3.2
ogg("fall", np.tanh(s * 1.2), .75)
# In the dark, muffled: steps come closer, something heavy is dragged and let go, steps go away.
s = np.zeros(int(SR * 5.3))
for source, at, loud in ((1.36, 0, .35), (4.89, .62, .6), (13.56, 1.45, .55), (17.63, 2.3, .55), (29.03, 3.15, .5), (14.14, 4.15, .45), (31.92, 4.75, .22)):
    place(s, clip("footsteps", source - .08, .42, 45, 700, .03, .2), at, loud)
place(s, clip("drag", 1.55, 3.05, 90, 1100, .3, .25), 1.1, .8)
ogg("drag", s, .8)
# Ears: very high notes, too close together to tell apart, so that they shimmer. They swell, hold, and are gone.
x = np.arange(int(SR * 9.5)) / SR
s = sum(a * np.sin(2 * np.pi * h * x + p + .6 * np.sin(2 * np.pi * r * x)) for h, a, p, r in ((8640, 1, 0, .23), (8643.1, .55, 1, .31), (9210, .3, 2, .17), (6890, .22, 3, .4)))
ogg("ringing", s * np.interp(x, [0, 1.2, 3.8, 6.6, 9.5], [0, 1, .85, .12, 0]) ** 1.3, .1)   # keep it gentle
# Standing: two steps to find their feet. Cut apart, as a floorboard squeaks between them.
s = np.zeros(int(SR * 1.2)); place(s, clip("footsteps", 4.8, .34, 45, 5000, .03, .12), .1, 1); place(s, clip("footsteps", 5.36, .4, 45, 5000, .03, .2), .68, .75)
ogg("stand", s, .9)
# Now and then, somewhere near: a few unhurried steps, then nothing. There is nobody.
s = np.zeros(int(SR * 3.6))
for source, at, loud in ((4.89, 0, .6), (13.56, .72, .8), (17.63, 1.42, 1), (29.03, 2.15, .9), (31.92, 2.95, .7)): place(s, clip("footsteps", source - .08, .42, 45, 2200, .03, .2), at, loud)
ogg("steps", s, .9)
ogg("silence", np.ones(SR * 60), 0)      # played as music, so that the game plays none of its own
def sd(name, **kw): return {"category": "ambient", "sounds": [{"name": f"sounds/backrooms/{name}", **kw}]}
dump(RP / "sounds/sound_definitions.json", {"format_version": "1.20.20", "sound_definitions": {
    "backrooms.hum": sd("hum", volume=.55, is3D=False), "backrooms.slip": sd("slip", is3D=False), **{f"backrooms.{k}": sd(k, is3D=False) for k in ("fall", "drag", "ringing", "stand")},
    "backrooms.silence": {"category": "music", "sounds": [{"name": "sounds/backrooms/silence", "stream": True}]},
    # Wet Hands, by C418: the game's own file, played from where the game keeps it. Not copied into this pack.
    "backrooms.home": {"category": "ambient", "sounds": [{"name": "sounds/music/game/piano2", "stream": True, "is3D": False}]},
    "backrooms.piano": {**sd("piano", volume=.7, stream=True), "min_distance": 5.0, "max_distance": 26.0},
    "backrooms.steps": {**sd("steps"), "min_distance": 6.0, "max_distance": 32.0},
    "backrooms.thud": {**sd("thud"), "min_distance": 6.0, "max_distance": 48.0},
    "backrooms.tick": {**sd("tick", volume=.7), "min_distance": 3.0, "max_distance": 20.0}}})

# ---------- the screens of the desk ----------
(RP / "textures/ui").mkdir(parents=True, exist_ok=True)
pictures = {"folder": logo.folder_icon(), "paper": logo.paper_icon(), **desk.pictures(RP / "textures/blocks")}
for name, picture in pictures.items(): picture.save(RP / f"textures/ui/backrooms_{name}.png")
dump(RP / "ui/server_form.json", desk.screens(pictures))

# ---------- manifests (stable UUIDs) ----------
uid = lambda s: str(uuid.uuid5(uuid.UUID("4b0d5f0e-6a0d-4d57-9c1e-2a7f30b1c955"), s))
# Do NOT raise V while developing: worlds remember the exact version and silently drop the pack
# if it changes. Set BUILD instead, such as "1.1 in progress, 2" (shown in the description); V changes only for a release.
V, ENG = [1, 1, 0], [1, 26, 60]
BUILD = ""                                                  # empty for a release
meta = {"license": "CC BY-SA 3.0"}
dump(RP / "manifest.json", {"format_version": 2, "metadata": meta, "header": {"name": "The Backrooms RP",
    "description": "Resources for The Backrooms", "uuid": uid("rp"), "version": V, "min_engine_version": ENG, "pack_scope": "world"},
    "capabilities": ["pbr"], "modules": [{"type": "resources", "uuid": uid("rpm"), "version": V}],
    "dependencies": [{"uuid": uid("bp"), "version": V}]})      # each pack asks for the other: turning on one turns on both
dump(BP / "manifest.json", {"format_version": 2, "metadata": meta, "header": {"name": "The Backrooms BP",
    "description": "An endless maze of yellow rooms. Something plays behind the walls. Do not look away." + (f" (build {BUILD})" if BUILD else ""), "uuid": uid("bp"), "version": V, "min_engine_version": ENG},
    "modules": [{"type": "data", "uuid": uid("bpd"), "version": V},
        {"type": "script", "language": "javascript", "entry": "scripts/main.js", "uuid": uid("bps"), "version": V}],
    "dependencies": [{"uuid": uid("rp"), "version": V}, {"module_name": "@minecraft/server", "version": "2.12.0"}, {"module_name": "@minecraft/server-ui", "version": "2.4.0"},
        {"module_name": "@minecraft/server-graphics", "version": "1.0.0"}]})
for pack in (RP, BP): shutil.copyfile(ROOT / "CREDITS.md", pack / "CREDITS.md")     # the credits go wherever the packs go
print("assets ok")
