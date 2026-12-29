"""Pack BP and RP into dist/The_Backrooms_<version>.mcaddon, the file people download. Run make_assets.py first."""
import json, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PACKS = ("BP", "RP")


def package():
    versions = {tuple(json.loads((ROOT / p / "manifest.json").read_text("utf8"))["header"]["version"]) for p in PACKS}
    assert len(versions) == 1, f"the packs disagree on the version: {versions}"
    out = ROOT / "dist" / f"The_Backrooms_{'.'.join(map(str, versions.pop()))}.mcaddon"
    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for pack in PACKS:
            for file in sorted((ROOT / pack).rglob("*")):
                if file.is_file():
                    z.write(file, f"Backrooms_{pack}/{file.relative_to(ROOT / pack).as_posix()}")
    return out


if __name__ == "__main__":
    out = package()
    print(out, f"{out.stat().st_size / 1e6:.1f} MB")
