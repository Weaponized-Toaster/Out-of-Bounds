"""Exercises the installer in a throwaway folder: add, change, remove, busy file, version guard."""
import json, shutil, sys, tempfile, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
import install as I
with tempfile.TemporaryDirectory() as t:
    t = Path(t); src, dst = t / "src", t / "dst"
    for n, v in {"manifest.json": "{}", "a/one.png": "1", "a/two.png": "2", "old/gone.json": "x"}.items():
        (src / n).parent.mkdir(parents=True, exist_ok=True); (src / n).write_text(v)
    assert len(I.sync(src, dst)[0]) == 4
    assert I.sync(src, dst) == ([], []), "second run must touch nothing"
    born = (dst / "a/two.png").stat().st_mtime_ns; folder = dst.stat().st_ino
    (src / "a/one.png").write_text("changed"); shutil.rmtree(src / "old")
    changed, gone = I.sync(src, dst)
    assert [f.name for f in changed] == ["one.png"] and [f.name for f in gone] == ["gone.json"] and not (dst / "old").exists()
    assert (dst / "a/two.png").stat().st_mtime_ns == born and dst.stat().st_ino == folder, "untouched files and folder stay"
    held = open(dst / "a/one.png"); threading.Timer(0.5, held.close).start()    # the game reading a file
    (src / "a/one.png").write_text("again"); began = time.time(); I.sync(src, dst)
    assert (dst / "a/one.png").read_text() == "again"; print(f"waited {time.time() - began:.1f}s for a busy file")
    fake = t / "mojang"; I.install(fake)
    m = fake / "development_behavior_packs/Backrooms_BP/manifest.json"; d = json.loads(m.read_text()); d["header"]["version"] = [0, 1, 0]; m.write_text(json.dumps(d))
    try: I.install(fake); raise AssertionError("guard did not stop a version change")
    except SystemExit: pass
print("installer ok")
