"""Ray-traces the real packs and layout: python tools/preview.py out.png SEED X Z YAW PITCH [HEIGHT] [FOV]
LIT=1 in the environment shows dark places as if the lights were on. An approximation for checking shapes, textures and placement. Not how the game lights a scene.
Pieces that are turned in their model, such as the folders on the table, are drawn straight."""
import json, math, os, subprocess, sys
import numpy as np
from numba import njit, prange, set_num_threads
from PIL import Image
from packs import FACES, Packs, ROOT
from textures import TINTS

R = 44                                                   # blocks loaded around the camera
Y0, H = 48, 24

@njit(cache=True)
def hit(o, d, first, count, items, lo, hi, tmax, any_hit):
    """Walks the block grid. Returns distance, box and face of the nearest hit."""
    c = np.floor(o).astype(np.int64); step = np.sign(d).astype(np.int64)
    inv = 1 / np.where(np.abs(d) < 1e-9, 1e-9, d); nxt = np.empty(3)
    for a in range(3): nxt[a] = ((c[a] + (step[a] > 0)) - o[a]) * inv[a] if step[a] else 1e9
    t0 = 0.
    while t0 < tmax:
        if not (0 <= c[0] < first.shape[0] and 0 <= c[1] < first.shape[1] and 0 <= c[2] < first.shape[2]): break
        t1 = min(nxt[0], nxt[1], nxt[2]); best, bi, bf = 1e9, -1, 0
        s = first[c[0], c[1], c[2]]
        for n in range(s, s + count[c[0], c[1], c[2]]):
            i, near, far, face = items[n], -1e9, 1e9, 0
            for a in range(3):
                p, q = (lo[i, a] - o[a]) * inv[a], (hi[i, a] - o[a]) * inv[a]; f = 2 * a + 1
                if p > q: p, q = q, p; f = 2 * a
                if p > near: near, face = p, f
                far = min(far, q)
            if near < far and near > 1e-4 and near < best and near <= t1 + 1e-4: best, bi, bf = near, i, face
        if bi >= 0 and best < tmax: return best, bi, bf
        a = 0 if nxt[0] <= nxt[1] and nxt[0] <= nxt[2] else (1 if nxt[1] <= nxt[2] else 2)
        t0 = nxt[a]; c[a] += step[a]; nxt[a] += abs(inv[a])
    return 1e9, -1, 0

@njit(parallel=True, cache=True)
def render(W, HH, o, right, up, fwd, first, count, items, lo, hi, ftex, fuv, col, bump, mer, lamps, lampc, fogc, fog0, fog1, amb):
    out = np.zeros((HH, W, 3)); T = col.shape[1]
    for py in prange(HH):
        for px in range(W):
            d = fwd + right * ((px + .5) / W * 2 - 1) + up * (1 - (py + .5) / HH * 2); d = d / np.sqrt((d * d).sum())
            t, i, f = hit(o, d, first, count, items, lo, hi, 60., False)
            if i < 0: out[py, px] = fogc; continue
            P = o + d * t; m = ftex[i, f]
            if m < 0: out[py, px] = np.array([1., 0., 1.]); continue        # magenta: a missing face is visible
            ax = f // 2; sg = 1. if f % 2 == 0 else -1.
            ua = 2 if ax == 0 else 0; va = 2 if ax == 1 else 1
            u = (P[ua] - lo[i, ua]) / (hi[i, ua] - lo[i, ua]); v = (P[va] - lo[i, va]) / (hi[i, va] - lo[i, va])
            if va == 1: v = 1 - v
            tu = min(T - 1, int((fuv[i, f, 0] + u * fuv[i, f, 2]) * T)); tv = min(T - 1, int((fuv[i, f, 1] + v * fuv[i, f, 3]) * T))
            C = col[m, tv, tu].astype(np.float64); E, Ro = mer[m, tv, tu, 0], mer[m, tv, tu, 1]
            N = np.zeros(3); N[ax] = sg; fade = 1 / (1 + (t / 9) ** 2)
            N[ua] -= bump[m, tv, tu, 0] * fade; N[va] -= bump[m, tv, tu, 1] * fade * (-1 if va == 1 else 1); N /= np.sqrt((N * N).sum())
            L = amb * C; S = P.copy(); S[ax] += sg * 2e-3
            for k in range(len(lamps)):
                q = lamps[k] - S; r2 = (q * q).sum()
                if r2 > 14 * 14: continue
                r = np.sqrt(r2); l = q / r; nl = (N * l).sum()
                if nl <= 0 or l[ax] * sg <= 0: continue
                if hit(S, l, first, count, items, lo, hi, r - .02, True)[1] >= 0: continue
                h = l - d; h /= np.sqrt((h * h).sum()); nh = max(0., (N * h).sum()); a2 = max(Ro, .08) ** 4
                spec = min(.04 * a2 / (np.pi * (nh * nh * (a2 - 1) + 1) ** 2 + 1e-6) * 2, 4.)
                L += (C + spec) * nl * lampc[k] * 3.1 / (1.2 + r2) * max(0., 1 - (r / 14) ** 2)
            L += C * E * 2.2
            g = min(1., max(0., (t - fog0) / (fog1 - fog0))) ** 1.3; out[py, px] = L * (1 - g) + fogc * g
    return out

@njit(cache=True)
def follow(px, py, cum, W, HH, o, right, up, fwd, first, count, items, lo, hi, ftex, fuv, col, bump, mer, lamps, lampc, spp, bounces):
    """The light reaching one pixel. Every panel is a glowing square, shadows have soft edges, and light bounces between surfaces."""
    T = col.shape[1]; K = len(lamps)
    total = np.zeros(3)
    for _ in range(spp):
        d = fwd + right * ((px + np.random.random()) / W * 2 - 1) + up * (1 - (py + np.random.random()) / HH * 2); d = d / np.sqrt((d * d).sum())
        p, thr = o.copy(), np.ones(3); far = 0.
        for depth in range(bounces + 1):
            t, i, f = hit(p, d, first, count, items, lo, hi, 80., False)
            if i < 0: break
            P = p + d * t; m = ftex[i, f]; far += t
            if m < 0: break
            ax = f // 2; sg = 1. if f % 2 == 0 else -1.; ua = 2 if ax == 0 else 0; va = 2 if ax == 1 else 1
            u = (P[ua] - lo[i, ua]) / (hi[i, ua] - lo[i, ua]); v = (P[va] - lo[i, va]) / (hi[i, va] - lo[i, va])
            if va == 1: v = 1 - v
            tu = max(0, min(T - 1, int((fuv[i, f, 0] + u * fuv[i, f, 2]) * T))); tv = max(0, min(T - 1, int((fuv[i, f, 1] + v * fuv[i, f, 3]) * T)))
            C = col[m, tv, tu].astype(np.float64)
            if depth == 0: total += C * mer[m, tv, tu, 0] * 9.
            G = np.zeros(3); G[ax] = sg; N = G.copy()
            if depth == 0:
                fade = 1 / (1 + (far / 9) ** 2); N[ua] -= bump[m, tv, tu, 0] * fade; N[va] -= bump[m, tv, tu, 1] * fade * (-1 if va == 1 else 1); N /= np.sqrt((N * N).sum())
            S = P + G * 2e-3; thr = thr * C; c = 0.
            for k in range(K): q = lamps[k] - S; c += 1 / (.5 + (q * q).sum()); cum[k] = c
            k = min(K - 1, np.searchsorted(cum, np.random.random() * c)); w = (cum[k] - (cum[k - 1] if k else 0.)) / c
            q = lamps[k] - S; q[0] += np.random.random() - .5; q[2] += np.random.random() - .5; r2 = (q * q).sum(); r = np.sqrt(r2); l = q / r; nl = (N * l).sum()
            if nl > 0 and l[ax] * sg > 0 and l[1] > 0 and hit(S, l, first, count, items, lo, hi, r - .02, True)[1] < 0:
                total += thr * lampc[k] * nl * l[1] / (np.pi * max(r2, .05) * w) * 9.
            a, b = np.random.random() * 2 * np.pi, np.random.random(); d = np.zeros(3)
            d[ax] = sg * np.sqrt(1 - b); d[ua] = np.cos(a) * np.sqrt(b); d[va] = np.sin(a) * np.sqrt(b); p = S
    return total / spp

@njit(parallel=True, cache=True)
def trace(W, HH, o, right, up, fwd, first, count, items, lo, hi, ftex, fuv, col, bump, mer, lamps, lampc, spp, bounces):
    """Follows light properly. Returns linear light."""
    out = np.zeros((HH, W, 3))
    for py in prange(HH):
        np.random.seed(py + 1); cum = np.empty(len(lamps))
        for px in range(W): out[py, px] = follow(px, py, cum, W, HH, o, right, up, fwd, first, count, items, lo, hi, ftex, fuv, col, bump, mer, lamps, lampc, spp, bounces)
    return out

def main(out, seed, x, z, yaw, pitch, height=1.62, fov=70, W=1280, HH=720, ss=2, scene=None):
    """scene: {b: boxes, zone, shape}, to show something built by hand instead of the level. With spp, returns traced light instead of saving."""
    set_num_threads(4)                                  # leave room for the game
    js = f"""import{{chunkBoxes,columnAt,areaAt}}from'./BP/scripts/layout.js';const b=[];const cx={math.floor(x)}>>4,cz={math.floor(z)}>>4;
    for(let i=-3;i<=3;i++)for(let k=-3;k<=3;k++)b.push(...chunkBoxes({seed},cx+i,cz+k));
    console.log(JSON.stringify({{b,zone:areaAt({seed},{math.floor(x)},{math.floor(z)}),shape:columnAt({seed},{math.floor(x)},{math.floor(z)}).shape}}))"""
    data = scene or json.loads(subprocess.run(["node", "--input-type=module", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    assert data["shape"] != "wall", "camera is inside a wall"
    ox, oz = math.floor(x) - R, math.floor(z) - R; n = 2 * R + 1; grid = np.full((n, H, n), "", object)
    for a, b, c, d, e, f, k in data["b"]:
        a, d, c, f = max(a - ox, 0), min(d - ox, n - 1), max(c - oz, 0), min(f - oz, n - 1)
        if a <= d and c <= f: grid[a:d + 1, b - Y0:e - Y0 + 1, c:f + 1] = "" if k == "air" else k
    P = Packs(); kinds = {k: P.boxes(k) for k in set(grid.ravel()) - {""}}
    mats = sorted({t[0] for bs in kinds.values() for *_, fs in bs for t in fs.values()}); ids = {m: i for i, m in enumerate(mats)}
    lo, hi, ftex, fuv, cells = [], [], [], [], {}
    lamps, lampc = [], []; colour = {f"light{'' if t == 'warm' else '_' + t}": v[2] for t, v in TINTS.items()}
    lin = lambda h: (np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255) ** 2.2
    def add(A, B, tex, uv):
        idx = len(lo); lo.append(A); hi.append(B); ftex.append(tex); fuv.append(uv)
        (x0, y0, z0), (x1, y1, z1) = np.floor(A + 1e-6).astype(int), np.ceil(B - 1e-6).astype(int)
        for cx in range(max(x0, 0), min(x1, n)):
            for cy in range(max(y0, 0), min(y1, H)):
                for cz in range(max(z0, 0), min(z1, n)): cells.setdefault((cx, cy, cz), []).append(idx)
    for (i, j, k), key in np.ndenumerate(grid):
        if not key: continue
        if key in colour: lamps.append((i + .5, j - .06, k + .5)); lampc.append(lin(colour[key]))
        for a, b, fs in kinds[key]:
            add(np.array(a) + (i, j, k), np.array(b) + (i, j, k), [ids[fs[f][0]] if f in fs else -1 for f in FACES], [fs[f][1:] if f in fs else (0, 0, 0, 0) for f in FACES])
    first, count, items = np.zeros((n, H, n), np.int64), np.zeros((n, H, n), np.int64), []
    for c, l in cells.items(): first[c], count[c] = len(items), len(l); items += l
    tex = ROOT / "RP/textures/blocks"; col, bump, mer = [], [], []
    for m in mats:
        s = json.loads((tex / f"{m}.texture_set.json").read_text())["minecraft:texture_set"]
        c = (np.asarray(Image.open(tex / f"{m}.png").convert("RGB")) / 255) ** 2.2; T = len(c); big = lambda a: a.repeat(512 // T, 0).repeat(512 // T, 1) if T < 512 else a; col.append(big(c.astype("f4")))
        h = np.asarray(Image.open(tex / f"{s['heightmap']}.png")) / 255 * .022 * T
        bump.append(big(np.dstack([(np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2]).astype("f4")))
        r = s["metalness_emissive_roughness"]
        mer.append(big((np.full((T, T, 3), r, float) if isinstance(r, list) else np.asarray(Image.open(tex / f"{r}.png")))[..., 1:].astype("f4") / 255))
    cy, sy, cp, sp = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch)    # yaw 0 = north, positive = east
    fwd, right, up = np.array([sy * cp, sp, -cy * cp]), np.array([cy, 0., sy]), np.array([-sy * sp, cp, cy * sp]); s = math.tan(math.radians(fov / 2))
    lit = "LIT" in os.environ; dark = data["zone"] == "dark" and not lit; wide = data["zone"] in ("open", "pillars")
    fogc = lin("#000000" if dark else "#968A58" if wide else "#8C7F4A") * .8; amb = np.array([1, .93, .74]) * (.45 if lit else .0 if dark else .11)
    if scene and "spp" in scene:
        return trace(W, HH, np.array([x - ox, 65 - Y0 + height, z - oz]), right * s * W / HH, up * s, fwd, first, count, np.array(items), np.array(lo), np.array(hi), np.array(ftex),
            np.array(fuv, float), np.array(col), np.array(bump), np.array(mer), np.array(lamps, float), np.array(lampc, float), scene["spp"], 4)
    img = render(W * ss, HH * ss, np.array([x - ox, 65 - Y0 + height, z - oz]), right * s * W / HH, up * s, fwd, first, count,
        np.array(items), np.array(lo), np.array(hi), np.array(ftex), np.array(fuv, float), np.array(col), np.array(bump), np.array(mer),
        np.array(lamps or [(0, -99, 0)], float), np.array(lampc or [(0, 0, 0)], float), fogc, *(scene["fog"] if scene else (1., 15.) if dark else (16., 60.) if wide else (10., 46.)), amb)
    if dark: img *= .33
    img = (img * (2.51 * img + .03)) / (img * (2.43 * img + .59) + .14); img = np.clip(img, 0, 1) ** (1 / 2.2) * 255
    Image.fromarray(img.astype("uint8")).resize((W, HH), Image.LANCZOS).save(out); print(out, data["zone"], len(lo), "boxes")

if __name__ == "__main__": main(sys.argv[1], int(sys.argv[2]), *map(float, sys.argv[3:]))
