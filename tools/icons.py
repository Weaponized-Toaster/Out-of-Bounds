"""Icon ideas for the pack, made from its own textures and rooms: python tools/icons.py  ->  tools/icons/*.png"""
import json, math, os, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter
from packs import ROOT
import preview

OUT = Path(os.environ.get("ICON_OUT", ROOT / "tools/icons")); OUT.mkdir(exist_ok=True); TEX = ROOT / "RP/textures/blocks"; S = 1024
pic = lambda name: Image.open(TEX / f"{name}.png").convert("RGB")

def shade(img, m):
    """Multiplies a picture by a brightness map."""
    return Image.fromarray((np.asarray(img, float) * np.clip(m, 0, 1.25)[..., None]).clip(0, 255).astype("uint8"))
def vignette(img, k=.55):
    y, x = np.mgrid[-1:1:img.height * 1j, -1:1:img.width * 1j]; return shade(img, 1 - k * np.clip((x * x + y * y) / 1.7, 0, 1) ** 1.2)
def view(name, x, z, yaw, pitch, height=1.62, fov=70):
    path = str(OUT / f"{name}.png"); preview.main(path, 77, x, z, yaw, pitch, height, fov, 512, 512, 2); return lifted(Image.open(path).convert("RGB").resize((S, S), Image.LANCZOS))
def lifted(img):
    """Brighter and yellower than the game: it has to read at the size of a thumbnail."""
    a = (np.asarray(img, float) / 255) ** .72 * 1.28; grey = a.mean(-1, keepdims=True); a = grey + (a - grey) * 1.12
    return Image.fromarray((a * (1.04, .985, .92) * 255).clip(0, 255).astype("uint8"))
def papered(blocks=2):
    """Wallpaper filling the icon, lit from above."""
    t = S // blocks; out = Image.new("RGB", (S, S))
    for i in range(blocks):
        for j in range(blocks): out.paste(pic("wall_a").resize((t, t), Image.LANCZOS), (i * t, j * t))
    y, x = np.mgrid[0:1:S * 1j, -1:1:S * 1j]; return lifted(shade(out, .80 - .55 * y ** 1.3 - .25 * x * x))
def figure(scale, cx, top, reach=0):
    """The outline of a player, 16 x 32 pixels, as everyone knows it."""
    m = Image.new("L", (S, S)); d = ImageDraw.Draw(m); b = lambda x0, y0, x1, y1: d.rectangle([cx + x0 * scale, top + y0 * scale, cx + x1 * scale - 1, top + y1 * scale - 1], fill=255)
    b(-4, 0, 4, 8); b(-4, 8, 4, 20); b(-8, 8, -4, 20); b(4, 8, 8, 20); b(-4, 20, 4, 32); return m

def save(name, img): vignette(img, .35).resize((256, 256), Image.LANCZOS).save(OUT / f"{name}.png")

def hallway():
    img = view("1_hallway", -147.5, 1.5, 0, .10, 1.62, 66); save("1_hallway", img)
def someone():
    img = view("2_someone", -72.5, 111.5, 0, .06, 1.62, 50); body = figure(9, S // 2 + 14, 492).filter(ImageFilter.GaussianBlur(2.2))
    img.paste((9, 8, 5), (0, 0), body); save("2_someone", img)
def doorway():
    img = papered(2); d = ImageDraw.Draw(img); oak = pic("door_top").resize((S, S)); m = Image.new("L", (S, S)); ImageDraw.Draw(m).rectangle([318, 236, 706, S], fill=255)
    trim = np.asarray(pic("skirting").resize((S, S)) if (TEX / "skirting.png").exists() else pic("wall_a").resize((S, S)), float)
    img.paste(shade(Image.fromarray(trim.astype("uint8")), np.full((S, S), .8)), (0, 0), m); d.rectangle([362, 280, 662, S], fill=(0, 0, 0))
    d.line([362, 280, 362, S], fill=(60, 50, 24), width=6); d.line([362, 280, 662, 280], fill=(60, 50, 24), width=6)
    save("3_doorway", img)
def noclip():
    """Someone who went through the wrong wall, and is still in it: head and shoulders under the wallpaper."""
    k, top = 46, 236; img = papered(2); m = figure(k, S // 2, top); body = np.asarray(m.filter(ImageFilter.GaussianBlur(5)), float) / 255
    near = np.asarray(m.filter(ImageFilter.GaussianBlur(34)), float) / 255; wide = np.asarray(m.filter(ImageFilter.GaussianBlur(15)), float) / 255
    out = np.asarray(img, float); out *= (1 - .62 * np.vstack([np.zeros((26, S)), near[:-26]]) * (1 - body))[..., None]
    gy, gx = np.gradient(wide); out *= (1 + np.clip((gy * 1.2 + gx * .5) * 26, -.6, .4))[..., None]       # paper stretched over the edges
    f = np.zeros((S, S)); y, x = np.mgrid[0:S, 0:S]; px, py = (x - S // 2) / k, (y - top) / k
    hollow = lambda cx, cy, rx, ry: np.clip(1.25 - np.sqrt(((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2), 0, .6) / .6
    f = np.maximum.reduce([hollow(-2, 3.4, 1.15, .95), hollow(2, 3.4, 1.15, .95), hollow(0, 6.3, 1.25, 1.1)])   # it is screaming
    save("4_noclip", Image.fromarray((out * (1 - .9 * f)[..., None]).clip(0, 255).astype("uint8")))
def photo():
    """The photograph from the first post (4chan, 12 May 2019), as if someone had found the place in the addon: only its real blocks, seen from the same spot."""
    js = f"const FRONT={json.dumps(FRONT)};" + """import{skirtingAt,CEILING as C,FLOOR as F}from'./BP/scripts/layout.js';const b=[];
    const wall=(x,z)=>(z==-5&&(x>=0||x<=-3))||(x==-7&&z<=-15&&z>=-21)||(z==-21&&x>=-7&&x<=-4)||z<=-27||x<=-14||x>=12||z>4;
    const lamp=(x,z)=>(x==-4||x==-3)&&[-10,-14,-19,-23].includes(z)||FRONT.some(([a,b])=>z==b&&(x==a||x==a+1));
    for(let x=-16;x<14;x++)for(let z=-30;z<7;z++){const put=(y,k)=>b.push([x,y,z,x,y,z,k]);put(F,'carpet');put(C+1,'plenum');
     if(wall(x,z)){put(F+1,'wall_base|wear=a');for(let y=F+2;y<C;y++)put(y,'wall|wear=a');put(C,'ceiling_edge');continue}
     put(C,lamp(x,z)?(lamp(x-1,z)?'light_panel|tint=warm,half=1':'light'):`ceiling|tile=${'abcd'[((x>>1)*7+(z>>1)*3)&3]},part=${(x&1)+2*(z&1)}`);
     const s=skirtingAt(wall,x,z);if(s)put(F+1,x==0&&z==-4?s+',socket=n':s)}
    console.log(JSON.stringify({b,zone:'halls',shape:'air',fog:[22,120]}))"""
    scene = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    big = int(os.environ.get("ICON_W", 1024)); scene["spp"] = int(os.environ.get("ICON_SPP", 48))
    a = preview.main(None, 77, .1, -.1, -.137, -.188, 2.12, 49.4, big, big * 3 // 4, 1, scene); np.save(OUT / "photo_light.npy", a); develop(a)
def develop(a=None):
    """Turns the traced light into a photograph: exposure, glow round the lamps, film curve."""
    a = np.load(OUT / "photo_light.npy") if a is None else a; h, w = a.shape[:2]; a = a @ CAMERA.T * EXPOSURE
    def soft(x, r):
        p = int(r * w / 1024 * 3) + 1; k = np.exp(-.5 * (np.arange(-p, p + 1) / (r * w / 1024)) ** 2); k /= k.sum(); x = np.pad(x, ((p, p), (p, p), (0, 0)), "edge")
        return np.apply_along_axis(np.convolve, 1, np.apply_along_axis(np.convolve, 0, x, k, "valid"), k, "valid")
    hot = np.clip(a - 1.1, 0, 5); a = a + soft(hot, 9) * .20 + soft(hot, 34) * .15 + soft(hot, 110) * .10
    a = (a * (2.51 * a + .03)) / (a * (2.43 * a + .59) + .14); a = np.clip(a, 0, 1) ** (1 / 2.2); grey = a.mean(-1, keepdims=True); a = (grey + (a - grey) * SATURATION) * (1.02, 1, .95)
    a += np.random.default_rng(3).normal(0, .004, a.shape)
    img = vignette(Image.fromarray((a * 255).clip(0, 255).astype("uint8")).filter(ImageFilter.GaussianBlur(.4)), .35); img.save(OUT / "photo_full.png")
    img.crop((round(w * .035), 0, round(w * .035) + h, h)).resize((256, 256), Image.LANCZOS).save(OUT / "6_photo.png")

EXPOSURE = float(os.environ.get("ICON_EXP", 4.8))
CAMERA = np.array([[.97, .05, 0], [.02, 1.03, 0], [0, .08, .85]])      # very slightly warm
SATURATION = .95
FRONT = json.loads(os.environ.get("ICON_FRONT", "[[2, 0], [-5, 0], [-1, 3], [0, -24]]"))      # lamps on the near side of the opening
def hole():
    img = view("5_hole", *HOLE); save("5_hole", img)

HOLE = (9.4, 13.6, 0, -.72, 1.9, 80)
if __name__ == "__main__":
    for job in sys.argv[1:] or ("hallway", "someone", "doorway", "noclip", "hole", "photo"): globals()[job]()
