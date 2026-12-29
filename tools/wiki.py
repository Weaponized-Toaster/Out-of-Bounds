"""Builds the wiki: wiki/*.html (just the words) -> docs/*.html (whole pages, which GitHub Pages serves as they are).

A page starts with lines of "key: value", then a line of "---", then its HTML.
  title   its name                   under   the page it belongs to, for the trail at the top
  class   level|object|entity, class, and three lines to put under the banner, separated by "|"
  image   for its place in a list    about   one line, for the same list and for search engines
The three lines always answer the same questions, in this order:
  level   is it safe?          is it secure?                        are there entities?
  object  is it safe to use?   what does it do when unwatched?      how common is it?
  entity  how does it behave?  how do you stop it or get away?      how often is it seen?
  found   for objects and entities: the levels they appear in, such as "level-0, level-1"

{{list:levels}} in a page becomes the list of every page under it.
{{levels}} in an object or entity becomes the list of levels it is found in, and {{found:objects}} or {{found:entities}}
in a level becomes the list of what is found there. Both come from "found", so they always agree.
"""
import html, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PAGES, OUT = ROOT / "wiki", ROOT / "docs"
SITE = "The Backrooms: Out of Bounds"
DOWNLOAD = "https://www.curseforge.com/minecraft-bedrock/addons/the-backrooms-out-of-bounds"  # the CurseForge page, once it is public
REPO = "https://github.com/Weaponized-Toaster/Out-of-Bounds"
NAV = [("wiki", "The Wiki"), ("levels", "Levels"), ("entities", "Entities"), ("objects", "Objects"), ("commands", "Commands")]

INK, PAPER = "#4d4336", "#ede9df"
COLOURS = {"0": "#f7e375", "1": "#ffc90e", "2": "#f59c00", "3": "#f95a00", "4": "#fe1701", "5": "#af0606", "?": "#8d8574"}
on = lambda rank: INK if rank in "012" else PAPER
poly = lambda points, fill: f'<polygon points="{points}" fill="{fill}"/>'

# The level banner is the Backrooms Wiki's Level Class component, redrawn (see credits.html). The other two are ours.
LINKS = ("423,352 842,595 842,724 765,769 765,642 423,446 275,531 275,695 359,742 359,832 200,742 200,481",
         "828,354 1051,484 1051,742 633,984 520,918 520,829 630,891 971,695 971,523 828,442 746,490 670,446",
         "515,542 593,586 484,650 484,1044 631,1129 773,1047 773,952 851,907 851,1090 627,1219 402,1090 402,606")


def badge(kind, rank, cls=""):
    c, mark = COLOURS[rank], on(rank)
    if kind == "level":
        shapes = (poly("627,20 1240,375 1240,1083 627,1437 17,1083 17,375", INK) + poly("627,77 1185,403 1185,1056 627,1382 70,1056 70,403", PAPER)
                  + poly("627,133 1128,430 1128,1028 627,1326 125,1028 125,430", c) + "".join(poly(p, mark) for p in LINKS))
        return f'<svg class="{cls}" viewBox="0 0 1257 1457" aria-hidden="true">{shapes}<text x="627" y="822" style="font-size:240px" fill="{mark}">{rank}</text></svg>'
    if kind == "object":  # a box seen from above, held at its corners
        square = lambda d, fill: f'<rect x="{d}" y="{d}" width="{360 - 2 * d}" height="{360 - 2 * d}" fill="{fill}"/>'
        corner = "M100 160V100H160"
        corners = "".join(f'<path d="{corner}" transform="rotate({a} 180 180)" fill="none" stroke="{mark}" stroke-width="22"/>' for a in (0, 90, 180, 270))
        return (f'<svg class="{cls}" viewBox="-8 -2 368 364" aria-hidden="true">{square(6, INK)}{square(22, PAPER)}{square(38, c)}'
                f'<path d="M38 38L100 100M322 38L260 100M38 322L100 260M322 322L260 260" stroke="{mark}" stroke-width="10"/>{corners}'
                f'<text x="180" y="221" style="font-size:116px" fill="{mark}">{rank}</text></svg>')
    # an eye
    ring = lambda r, fill: f'<circle cx="180" cy="180" r="{r}" fill="{fill}"/>'
    lashes = "".join(f'<path d="M180 76V48" transform="rotate({a} 180 180)" stroke="{mark}" stroke-width="16"/>' for a in (-50, -25, 0, 25, 50, 130, 155, 180, 205, 230))
    return (f'<svg class="{cls}" viewBox="-6 -2 370 364" aria-hidden="true">{ring(176, INK)}{ring(160, PAPER)}{ring(144, c)}{lashes}'
            f'<path d="M58 180Q180 58 302 180Q180 302 58 180Z" fill="none" stroke="{mark}" stroke-width="18" stroke-linejoin="miter"/>'
            f'<text x="180" y="216" style="font-size:104px" fill="{mark}">{rank}</text></svg>')


def end(kind, rank):
    c = COLOURS[rank]
    band = f'<rect width="150" height="138" fill="{INK}"/><rect y="12" width="150" height="114" fill="{PAPER}"/><rect y="24" width="150" height="90" fill="{c}"/>'
    if kind == "level":
        return (f'<svg class="end" viewBox="0 0 146 138"><defs><clipPath id="tip"><polygon points="0,69 61,0 146,0 146,138 61,138"/></clipPath></defs><g clip-path="url(#tip)">{band}'
                + poly("0,69 61,0 121,0 61,69 121,138 61,138", INK) + poly("134,8 151,8 96,69 151,130 134,130 78,69", INK) + "</g></svg>")
    if kind == "object":  # a tag, with a hole for the string
        return (f'<svg class="end" viewBox="0 0 146 138">' + poly("0,44 44,0 146,0 146,138 44,138 0,94", INK) + poly("12,49 49,12 146,12 146,126 49,126 12,89", PAPER)
                + poly("24,54 54,24 146,24 146,114 54,114 24,84", c) + f'<circle cx="66" cy="69" r="23" fill="{INK}"/><circle cx="66" cy="69" r="12" fill="#f6f3ec"/>'
                + poly("112,24 124,24 124,114 112,114", INK) + "</svg>")
    torn = "14,0 146,0 146,138 6,138 22,112 0,96 26,74 4,52 24,34"  # something had hold of it
    return (f'<svg class="end" viewBox="0 0 146 138"><defs><clipPath id="torn"><polygon points="{torn}"/></clipPath></defs><g clip-path="url(#torn)">{band}'
            f'<rect width="52" height="138" fill="{INK}"/>' + "".join(poly(f"{x + 34},0 {x + 44},0 {x + 10},138 {x},138", "#f6f3ec") for x in (28, 58, 88)) + "</g></svg>")


LABELS = {"level": "Survival difficulty:", "object": "Object hazard:", "entity": "Entity threat:"}


def banner(text):
    kind, rank, *lines = [part.strip() for part in text.split("|")]
    points = "".join(f"<li>{line}</li>" for line in lines)
    return (f'<div class="class {kind}" style="--c:{COLOURS[rank]};--on:{on(rank)}"><div class="strip">{end(kind, rank).replace("<svg ", chr(60) + "svg aria-hidden=" + chr(34) + "true" + chr(34) + " ")}'
            f'<div class="band"><span class="label">{LABELS[kind]}</span><span class="rank">Class {rank}</span></div></div>{badge(kind, rank, "badge")}<ul>{points}</ul></div>')


def read(path):
    head, body = path.read_text("utf8").split("\n---\n", 1)
    return {"name": path.stem, "body": body, **{k.strip(): v.strip() for k, v in (line.split(":", 1) for line in head.splitlines() if line.strip())}}


levels_of = lambda p: [name.strip() for name in p.get("found", "").split(",") if name.strip()]


def entries(chosen):
    found = sorted(chosen, key=lambda p: (int(p.get("order", 0)), p["title"]))
    rows = []
    for p in found:
        kind, rank = [x.strip() for x in p["class"].split("|")[:2]]
        rows.append(f'<li><a href="{p["name"]}.html"><img src="img/{p["image"]}" alt="" loading="lazy"><span><strong>{p["title"]}</strong>{p["about"]}</span>'
                    f'<span role="img" aria-label="Class {rank}">{badge(kind, rank)}</span></a></li>')
    return f'<ul class="entries">{"".join(rows)}</ul>'


def page(p, pages):
    trail, up = [], p.get("under")
    while up:
        trail.insert(0, f'<a href="{up}.html">{pages[up]["title"]}</a>')
        up = pages[up].get("under")
    section = p["name"] if any(p["name"] == n for n, _ in NAV) else p.get("under")
    nav = "".join(f'<a href="{n}.html"{" aria-current=" + chr(34) + "page" + chr(34) if n == section else ""}>{t}</a>' for n, t in NAV)
    body = re.sub(r"\{\{list:(\w+)\}\}", lambda m: entries(q for q in pages.values() if q.get("under") == m[1]), p["body"])
    body = re.sub(r"\{\{found:(\w+)\}\}", lambda m: entries(q for q in pages.values() if q.get("under") == m[1] and p["name"] in levels_of(q)), body)
    if p.get("under") in ("objects", "entities"):
        assert levels_of(p) and "{{levels}}" in body, f'{p["name"]} has to say which levels it is found in'
        assert all(pages.get(name, {}).get("under") == "levels" for name in levels_of(p)), f'{p["name"]}: no such level'
        body = body.replace("{{levels}}", entries(pages[name] for name in levels_of(p)))
    body = body.replace("{{download}}", f'<a class="button main" href="{DOWNLOAD}">Download on CurseForge</a>' if DOWNLOAD else '<span class="button soon">Download: coming soon</span>')
    head = "" if p["name"] == "index" else f'<h1>{p["title"]}{"<small>" + p["subtitle"] + "</small>" if "subtitle" in p else ""}</h1>'
    title = SITE if p["name"] == "index" else f'{p["title"]} | {SITE}'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(p["about"], quote=True)}">
<link rel="icon" href="img/icon.png">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="ceiling"><div class="lamp" aria-hidden="true"></div>
<div class="bar"><a class="site" href="index.html">{SITE}</a><nav aria-label="Main">{nav}</nav></div></header>
<main>
{f'<p class="trail">{" / ".join(trail)} / {p["title"]}</p>' if trail else ""}
{head}
{banner(p["class"]) if "class" in p else ""}
{body.strip()}
</main>
<footer>
<p><a href="changelog.html">Changelog</a> &middot; <a href="credits.html">Credits and license</a> &middot; <a href="{REPO}">GitHub</a></p>
<p>Based on the <a href="https://backrooms-wiki.wikidot.com/">Backrooms Wiki</a>. Licensed under <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>. Not affiliated with or endorsed by Mojang, Microsoft or the Backrooms Wiki.</p>
</footer>
<script src="lamp.js"></script>
</body>
</html>
"""


def build():
    pages = {path.stem: read(path) for path in sorted(PAGES.glob("*.html"))}
    for old in OUT.glob("*.html"):
        if old.stem not in pages:
            old.unlink()
    for name, p in pages.items():
        (OUT / f"{name}.html").write_text(page(p, pages), "utf8", newline="\n")
    (OUT / ".nojekyll").touch()
    # Every link and picture has to lead somewhere.
    for file in OUT.glob("*.html"):
        text = file.read_text("utf8")
        assert "{{" not in text, f"{file.name} has something left to fill in"
        for ref in re.findall(r'(?:href|src)="([^"]+)"', text):
            if not ref.startswith("https:"):
                target, _, anchor = ref.partition("#")
                target = OUT / (target or file.name)
                assert target.exists(), f"{file.name} points to {ref}, which is not there"
                assert not anchor or f'id="{anchor}"' in target.read_text("utf8"), f"{file.name}: no {ref}"
    return len(pages)


if __name__ == "__main__":
    print(build(), "pages")
