"""The logo of the M.E.G., redrawn as shapes after the one by Kosef Sturre (CC BY-SA 3.0), and what it is printed on."""
from PIL import Image, ImageDraw, ImageFont

LABELS = ("Level 0", "Hazards", "Objects", "Recovered Notes", "unknown")      # the names in BP/scripts/papers.js
W, H = 1152, 572; MIDDLE = 576
BIRD = [(6,10),(402,119),(405,161),(413,187),(432,221),(453,243),(481,261),(513,276),(516,263),(530,254),(548,247),(535,260),(527,273),(526,285),(533,303),(545,325),(558,336),(567,336),(563,347),
        (567,360),(576,373),(576,493),(571,503),(567,521),(567,546),(529,518),(537,502),(549,483),(536,497),(523,513),(501,496),(512,485),(524,471),(511,483),(497,493),(468,470),(491,465),(511,453),
        (530,428),(531,400),(521,361),(506,329),(477,299),(498,326),(507,348),(471,347),(439,340),(439,306),(430,279),(432,311),(426,336),(368,317),(379,290),(382,251),(370,287),(358,313),(302,288),
        (325,268),(335,238),(313,263),(290,281),(238,252),(281,233),(309,207),(266,229),(224,242),(171,202),(221,200),(271,189),(211,195),(161,193),(106,140),(161,149),(204,153),(151,143),(97,132),
        (22,41),(100,75),(181,100),(121,81),(61,56),(21,30)]
RINGS = [[(413,176),(441,151),(473,133),(508,123),(508,168),(481,177),(456,193),(433,218)], [(453,241),(476,211),(507,191),(507,207),(483,223),(464,250)],
         [(438,344),(456,381),(486,416),(520,436),(526,424),(496,405),(468,374),(454,348)]]
EYE = [(547,304),(557,312),(564,322),(563,335),(551,328),(544,315)]
CUBE = [(576,98),(641,130),(641,214),(576,247),(511,214),(511,130)]


def meg(width):
    """The logo as a mask, this many pixels wide."""
    k = max(1, round(width * 4 / W)) ; im = Image.new("L", (W * k, H * k)); d = ImageDraw.Draw(im); at = lambda ps: [(x * k, y * k) for x, y in ps]
    for shape in (BIRD, EYE, *RINGS):
        d.polygon(at(shape), fill=255); d.polygon(at([(2 * MIDDLE - x, y) for x, y in shape]), fill=255)
    d.line(at([*CUBE, CUBE[0], CUBE[1]]), fill=255, width=9 * k, joint="curve")
    for corner in (CUBE[1], CUBE[3], CUBE[5]): d.line(at([(576, 163), corner]), fill=255, width=9 * k)
    return im.resize((width, round(width * H / W)), Image.LANCZOS)


def words(text, height):
    font = ImageFont.load_default(height); box = font.getbbox(text)
    im = Image.new("L", (box[2] - box[0] + 4, box[3] - box[1] + 4)); ImageDraw.Draw(im).text((2 - box[0], 2 - box[1]), text, fill=255, font=font); return im


def cover(label, size, shape):
    """Ink and sticker of a folder's front, as two masks. shape: its width and depth; the picture is stretched over it later."""
    w, h = (round(v * 200) for v in shape); ink, sticker = Image.new("L", (w, h)), Image.new("L", (w, h)); d = ImageDraw.Draw(sticker)
    logo = meg(round(w * .56)); ink.paste(logo, ((w - logo.width) // 2, round(h * .12)))
    d.rounded_rectangle([w * .12, h * .66, w * .88, h * .88], w * .012, fill=255)
    name = words(label if label.islower() else label.upper(), 150); most = (w * .70, h * .12); k = min(most[0] / name.width, most[1] / name.height); name = name.resize((round(name.width * k), round(name.height * k)), Image.LANCZOS)
    if label.islower(): name = name.rotate(3, Image.BICUBIC, expand=True)          # by hand
    ink.paste(name, ((w - name.width) // 2, round(h * .77 - name.height / 2)))
    return tuple(m.resize((size, size), Image.LANCZOS) for m in (ink, sticker))


def folder_icon(n=128):
    k = 4; im = Image.new("RGBA", (n * k, n * k)); d = ImageDraw.Draw(im); u = n * k / 128
    d.rounded_rectangle([8*u, 20*u, 62*u, 60*u], 7*u, fill=(176, 138, 78)); d.rounded_rectangle([8*u, 32*u, 120*u, 110*u], 6*u, fill=(176, 138, 78))
    d.rectangle([14*u, 36*u, 114*u, 60*u], fill=(240, 234, 214)); d.rounded_rectangle([8*u, 44*u, 120*u, 110*u], 6*u, fill=(217, 180, 114))
    logo = meg(round(94 * u)); im.paste((62, 44, 26), (round(17 * u), round(53 * u)), logo); return im.resize((n, n), Image.LANCZOS)


def paper_icon(n=128):
    k = 4; im = Image.new("RGBA", (n * k, n * k)); d = ImageDraw.Draw(im); u = n * k / 128
    d.rectangle([22*u, 8*u, 106*u, 120*u], fill=(150, 142, 122)); d.rectangle([24*u, 10*u, 104*u, 118*u], fill=(240, 234, 214))
    logo = meg(round(64 * u)); im.paste((62, 44, 26), (round(32 * u), round(17 * u)), logo)
    for i in range(6): d.rectangle([32*u, (60 + 9*i)*u, (96 if i % 3 < 2 else 70)*u, (63 + 9*i)*u], fill=(140, 130, 112))
    return im.resize((n, n), Image.LANCZOS)

