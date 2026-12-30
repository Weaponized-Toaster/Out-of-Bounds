"""The screens of the desk in the Manila Room: seen from above, an open folder, and a document. Bedrock draws them from RP/ui/server_form.json."""
import math
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
import blocks, logo

K = 4                                                            # pixels of a picture for each unit on screen
INK, CREAM = [.17, .12, .08], [.93, .90, .80]
DESK = 200; UNIT = DESK / 32                                     # the table is 32 pixels of a block across
HIT = (46, 38)                                                   # where a folder can be clicked: its middle, so they never share a spot
FOLDER, PAPER = (290, 194), (196, 204)
UI = "textures/ui/backrooms_"
KEY = "backrooms_"                                               # every title of ours starts with this, see LOOKS in papers.js
dark = tuple(round(v * 255) for v in INK)


# ---------- the pictures ----------
def table(tex):
    k = UNIT * K; n = DESK * K; at = lambda ps: [((x + 16) * k, (z + 16) * k) for x, z in ps]
    R = 15.5; b = R * math.tan(math.pi / 8); half = n // 2; oak = Image.open(tex / "oak.png").convert("RGB").resize((half, half)); top = Image.new("RGBA", (n, n))
    for x in (0, half):
        for y in (0, half): top.paste(oak, (x, y))
    m = Image.new("L", (n, n)); ImageDraw.Draw(m).polygon(at([(-R, -b), (-b, -R), (b, -R), (R, -b), (R, b), (b, R), (-b, R), (-R, b)]), fill=255); top.putalpha(m)
    for x, z, turn in blocks.SHEETS: lay(top, Image.open(tex / "paper.png").convert("RGBA").resize((round(5.5 * k), round(7.2 * k)), Image.LANCZOS), at([(x, z)])[0], turn)
    return top

def lay(onto, piece, middle, turn):
    piece = piece.rotate(turn, Image.BICUBIC, expand=True); x, y = (round(m - s / 2) for m, s in zip(middle, piece.size))
    shade = Image.new("RGBA", piece.size, (0, 0, 0, 0)); shade.putalpha(piece.getchannel("A").point(lambda v: v * 2 // 5)); onto.alpha_composite(shade, (x + 5, y + 6)); onto.alpha_composite(piece, (x, y))

def folder(tex, n, lit):
    """One folder as it lies on the table, and the same with a bright edge for when it is pointed at."""
    k = UNIT * K; turn = blocks.FOLDERS[n][2]; w, h = (round(v * k) for v in blocks.FOLDER); pad = 12
    piece = Image.open(tex / f"folder_{n}.png").convert("RGBA").resize((w, h), Image.LANCZOS); card = Image.new("RGBA", (w + 2 * pad, h + 2 * pad))
    if lit: ImageDraw.Draw(card).rectangle([pad - 5, pad - 5, w + pad + 4, h + pad + 4], fill=(255, 246, 214, 255))
    card.paste(piece, (pad, pad)); s = card.rotate(turn, Image.BICUBIC, expand=True).size; s = tuple(v + v % 2 + 16 for v in s)
    out = Image.new("RGBA", s); lay(out, card, (s[0] / 2, s[1] / 2), turn); return out

def grainy(size, colour, amount=5, seed=3):
    w, h = size; rng = np.random.default_rng(seed); fine = rng.normal(0, amount * .5, (h, w)); soft = np.asarray(Image.fromarray(rng.normal(128, 60, (h // 40 + 2, w // 40 + 2)).clip(0, 255).astype("uint8")).resize((w, h), Image.BICUBIC)) / 128. - 1
    return Image.fromarray((np.array(colour, float) + (fine + soft * amount)[..., None]).clip(0, 255).astype("uint8")).convert("RGBA")

def shadowed(size, paint):
    """Something with a soft shadow, inside a picture of this size."""
    n = tuple(v * K for v in size); shape = Image.new("RGBA", n); paint(shape, ImageDraw.Draw(shape)); shade = Image.new("RGBA", n)
    shade.putalpha(shape.getchannel("A").point(lambda v: v // 2).filter(ImageFilter.GaussianBlur(6))); out = Image.new("RGBA", n); out.alpha_composite(shade, (4, 6), (0, 0, n[0] - 4, n[1] - 6)); out.alpha_composite(shape); return out

def cut(im, onto, box, radius=0):
    m = Image.new("L", onto.size); ImageDraw.Draw(m).rounded_rectangle(box, radius, fill=255); sheet = Image.new("RGBA", onto.size); sheet.paste(im.resize((box[2] - box[0] + 1, box[3] - box[1] + 1)), box[:2]); onto.paste(sheet, (0, 0), m)

def open_folder():
    w, h = (v * K for v in FOLDER); mid = w // 2
    def paint(im, d):
        cut(grainy((w, h), (188, 150, 88)), im, (w - 330, 8, w - 90, 60), 18)                       # the tab
        cut(grainy((w, h), (208, 171, 107)), im, (16, 28, w - 17, h - 21), 14)
        d.rectangle([mid - 10, 30, mid + 9, h - 23], fill=(176, 139, 82)); d.line([(mid, 30), (mid, h - 23)], fill=(148, 114, 64), width=4)
        cut(grainy((w, h), (238, 231, 211), 3, 8), im, (mid + 26, 44, w - 34, h - 38))              # what is in it
        mark = logo.meg(400); im.paste(dark, ((mid - 400) // 2 + 8, 96), mark)
        d.rectangle([64, 330, mid - 50, 334], fill=(120, 90, 50))
    return shadowed(FOLDER, paint)

def sheet():
    w, h = (v * K for v in PAPER)
    def paint(im, d):
        cut(grainy((w, h), (240, 234, 216), 3, 5), im, (14, 12, w - 15, h - 21))
        mark = logo.meg(170); im.paste(dark, (44, 34), mark)
        name = logo.words("MAJOR EXPLORER GROUP", 30); im.paste(dark, (236, 38), name)
        d.rectangle([44, 128, w - 45, 132], fill=dark); d.rectangle([44, 137, w - 45, 138], fill=dark)
    return shadowed(PAPER, paint)

def torn():
    """Not an official document: a page out of a notebook."""
    w, h = (v * K for v in PAPER)
    def paint(im, d):
        rng = np.random.default_rng(11); page = grainy((w, h), (236, 226, 188), 5, 21); p = ImageDraw.Draw(page)
        for y in range(150, h, 44): p.line([(0, y), (w, y)], fill=(170, 178, 178), width=2)
        edge = [(14, h - 21), (14, 40)] + [(x, 26 + rng.uniform(-9, 9)) for x in range(14, w - 14, 13)] + [(w - 15, 34), (w - 15, h - 21)]
        m = Image.new("L", (w, h)); ImageDraw.Draw(m).polygon(edge, fill=255); im.paste(page, (0, 0), m)
        for y in (150, h // 2, h - 160): d.ellipse([30, y, 52, y + 22], fill=(0, 0, 0, 0))
    return shadowed(PAPER, paint)

def strip(size, state):
    """A row or a button: a slip of paper, brighter when it is pointed at."""
    w, h = (v * K for v in size); fill = {"": (226, 215, 186), "_hover": (255, 249, 228), "_pressed": (203, 189, 154)}[state]; im = grainy((w, h), fill, 2, 9); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w - 1, h - 1], outline=dark if state else (150, 130, 92), width=4 if state else 2); return im

ROW, TAB = (120, 17), (86, 16)
def pictures(tex):
    out = {"table": table(tex), "open_folder": open_folder(), "sheet": sheet(), "torn": torn()}
    for n in range(len(blocks.FOLDERS)): out |= {f"folder_{n}": folder(tex, n, False), f"folder_{n}_hover": folder(tex, n, True)}
    for name, size in (("row", ROW), ("tab", TAB)): out |= {f"{name}{s}": strip(size, s) for s in ("", "_hover", "_pressed")}
    return out


# ---------- the screens ----------
def image(name, size, layer=1, **more): return {"type": "image", "texture": UI + name, "size": list(size), "layer": layer, **more}
def label(text, layer, **more): return {"type": "label", "text": text, "color": INK, "shadow": False, "layer": layer, **more}
TOP = {"anchor_from": "top_left", "anchor_to": "top_left"}
PICK = [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}]                          # tells the game which button it was
NAME = [{"binding_name": "#form_button_text", "binding_type": "collection", "binding_collection_name": "form_buttons"}]

def only(look):
    """Shown only for titles that start with this. A text minus something that is not in it stays the same."""
    return [{"binding_name": "#title_text"}, {"binding_type": "view", "source_property_name": f"(not ((#title_text - '{KEY}{look}:') = #title_text))", "target_property_name": "#visible"}]
def heading(look, **more):
    return label("#text", 5, bindings=[{"binding_name": "#title_text"}, {"binding_type": "view", "source_property_name": f"(#title_text - '{KEY}{look}:')", "target_property_name": "#text"}], **more)

def slip(name, size):
    face = lambda state: {"type": "panel", "size": list(size), "controls": [{"paper": image(name + state, size, 1)}, {"words": label("#form_button_text", 3, size=[size[0] - 8, 10], text_alignment="center" if name == "tab" else "left", bindings=NAME)}]}
    return {"size": list(size), "$pressed_button_name": "button.form_button_click", "bindings": PICK, "controls": [{"default": face("")}, {"hover": face("_hover")}, {"pressed": face("_pressed")}]}

def folder_button(n, pic):
    x, z, _, on = blocks.FOLDERS[n]; size = [v / K for v in pic.size]
    tag = {"type": "image", "texture": "textures/ui/Black", "alpha": .8, "size": ["100%cm + 8px", 13], "layer": 20, "propagate_alpha": False, "offset": [0, -26],
           "controls": [{"name": {**label("#form_button_text", 21, bindings=NAME), "color": CREAM}}]}
    face = lambda hover, move: {"type": "panel", "size": ["100%", "100%"], "controls": [{"folder": image(f"folder_{n}{hover}", size, 2 + on, offset=[0, move])}, *([{"tag": tag}] if hover else [])]}
    return {"collection_index": n, "size": list(HIT), "offset": [round(x * UNIT, 2), round(z * UNIT, 2)], "layer": 2 + 4 * on, "$pressed_button_name": "button.form_button_click", "bindings": PICK,
            "controls": [{"default": face("", 0)}, {"hover": face("_hover", -1)}, {"pressed": face("_hover", 0)}]}

def close(x, y): return {"close@common.close_button": {"$close_button_offset": [x, y], "layer": 30}}
def scroll(content, size, offset): return {"scroll@common.scrolling_panel": {**TOP, "$show_background": False, "size": list(size), "offset": list(offset), "$scrolling_content": f"server_form.{content}", "$scroll_size": [5, "100% - 4px"],
            "$scrolling_pane_size": ["100%", "100%"], "$scrolling_pane_offset": [0, 0], "$scroll_bar_right_padding_size": [0, 0], "layer": 4}}
def buttons(which, across):
    """The buttons of the form in a row, or in a column."""
    return {"type": "stack_panel", "orientation": "horizontal" if across else "vertical", "size": ["100%c", TAB[1]] if across else [ROW[0], "100%c"], "collection_name": "form_buttons",
            "factory": {"name": "buttons", "control_ids": {"button": f"@server_form.{KEY}{which}"}}, "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}]}

def screens(pics):
    lift = [{"array_name": "controls", "operation": "insert_back", "value": [{f"{KEY}forms": {"type": "panel", "factory": {"name": "server_form_factory", "control_ids": {"long_form": f"@server_form.{KEY}form"}}}}]}]
    aside = [{"array_name": "bindings", "operation": "insert_back", "value": [{"binding_name": "#title_text"}, {"binding_type": "view", "source_property_name": f"((#title_text - '{KEY}') = #title_text)", "target_property_name": "#visible"}]}]
    page = lambda look, art: {"type": "panel", "size": list(PAPER), "bindings": only(look), "controls": [{"paper": image(art, PAPER)}, close(-8, 8),
        {"heading": heading(look, **TOP, offset=[59, 19] if look == "paper" else [20, 18], size=[116, 10])},
        scroll(f"{KEY}{'words' if look == 'paper' else 'scrawl'}", (172, 134), (12, 38)), {"tabs": {**buttons("tab", True), "anchor_from": "bottom_middle", "anchor_to": "bottom_middle", "offset": [0, -9], "layer": 6}}]}
    words = lambda pad, **more: {"type": "panel", **TOP, "size": ["100% - 6px", "100%c + 6px"], "controls": [{"text": label("#form_text", 5, **TOP, offset=[pad, 2], size=[f"100% - {pad + 2}px", "default"], **more)}]}
    return {"namespace": "server_form", "main_screen_content": {"modifications": lift}, "long_form": {"modifications": aside},
        f"{KEY}form": {"type": "panel", "size": [0, 0], "layer": 2, "controls": [
            {"desk": {"type": "panel", "size": [DESK, DESK], "bindings": only("desk"), "controls": [{"table": image("table", (DESK, DESK))}, close(4, -4),
                {"folders": {"type": "collection_panel", "size": ["100%", "100%"], "collection_name": "form_buttons", "layer": 2,
                    "controls": [{f"folder_{n}@common.button": folder_button(n, pics[f"folder_{n}"])} for n in range(len(blocks.FOLDERS))]}}]}},
            {"folder": {"type": "panel", "size": list(FOLDER), "bindings": only("folder"), "controls": [{"card": image("open_folder", FOLDER)}, close(-6, 10),
                {"heading": heading("folder", **TOP, offset=[16, 90], size=[116, 10])}, {"about": label("#form_text", 5, **TOP, offset=[16, 106], size=[114, "default"])},
                scroll(f"{KEY}rows", (128, 154), (FOLDER[0] / 2 + 8, 28))]}},
            {"paper": page("paper", "sheet")}, {"note": page("note", "torn")}]},
        f"{KEY}rows": {**buttons("row", False), **TOP}, f"{KEY}words": words(2), f"{KEY}scrawl": words(10, line_padding=1.5),
        f"{KEY}row@common.button": slip("row", ROW), f"{KEY}tab@common.button": slip("tab", TAB)}
