"""Updates the packs inside Minecraft's development folders, safely while the game is open.

Only changed files are touched and the folders are never removed, so the game never finds
the pack missing. Only ever touches its own two folders.
"""
import json, os, shutil, sys, tempfile, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def swap(src, dst):
    """Put a finished copy in place in one step. Waits briefly if the game is reading the file."""
    dst.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(20):
        try:
            return os.replace(src, dst)
        except PermissionError:
            if attempt == 19: raise
            time.sleep(0.1)

def sync(src, dst):
    """Make dst match src. Returns (files written, files removed)."""
    files = lambda d: {p.relative_to(d) for p in d.rglob("*") if p.is_file()} if d.exists() else set()
    want, have = files(src), files(dst)
    changed = [f for f in sorted(want) if f not in have or (src / f).read_bytes() != (dst / f).read_bytes()]
    dst.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT) as staging:       # same drive, so the swap is instant
        for n, f in enumerate(changed):
            shutil.copyfile(src / f, Path(staging) / str(n))
        # Definitions go last, so nothing ever points at a texture that is not there yet.
        for n, f in sorted(enumerate(changed), key=lambda e: e[1].suffix in (".json", ".js")):
            swap(Path(staging) / str(n), dst / f)
    gone = sorted(have - want)
    for f in gone: (dst / f).unlink()
    for d in sorted((p for p in dst.rglob("*") if p.is_dir()), reverse=True):
        if not any(d.iterdir()): d.rmdir()
    assert files(dst) == want and all((src / f).read_bytes() == (dst / f).read_bytes() for f in want), "copy does not match"
    return changed, gone

def version(pack):
    manifest = pack / "manifest.json"
    return json.loads(manifest.read_text(encoding="utf-8"))["header"]["version"] if manifest.exists() else None

def install(mojang):
    pairs = [(ROOT / s, mojang / f"development_{k}_packs" / f"Backrooms_{s}") for s, k in (("RP", "resource"), ("BP", "behavior"))]
    for src, dst in pairs:
        if version(dst) not in (None, version(src)) and "--new-version" not in sys.argv:
            sys.exit(f"Stopped: {src.name} is version {version(src)} but {version(dst)} is installed. Worlds remember the exact\n"
                     "version, so this would make them drop the pack. Keep the version fixed, or pass --new-version.")
    for src, dst in pairs:
        changed, gone = sync(src, dst)
        print(f"{dst.name}: {len(changed)} updated, {len(gone)} removed")

if __name__ == "__main__":
    install(Path(os.environ["APPDATA"]) / "Minecraft Bedrock/Users/Shared/games/com.mojang")
