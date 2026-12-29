import test from "node:test";
import assert from "node:assert/strict";
import { AREAS, PIT_DEPTH, areaAt, canShift, cellAt, findArea, safeSpot, shiftCell, turns, wakeSpot, columnAt, chunkBoxes, eras, startOver, exitIn, thingIn, cellCentre, skirtingAt, lampKey, WET_LEVELS, POOLS, DEPTHS, keyAt, radioAt, zoneOf, FLOOR, CEILING } from "../BP/scripts/layout.js";
const SEEDS = [1, 77, 123456, 2000000000];
const blocked = (c) => c.shape === "wall" || c.hole || Boolean(c.manila?.item);
/** Shifts most of the cells around the origin, some of them several times. */
function shiftLots(seed, reach) {
  let n = 0;
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) for (let k = 0; k < (i * 7 + j * 3 & 3); k++) if (canShift(seed, i, j)) { turns.set(`${i},${j}`, (turns.get(`${i},${j}`) ?? 0) + 1); n++; }
  return n;
}
for (const shifted of [false, true]) test(`everywhere is reachable without crossing a hole${shifted ? ", even after thousands of shifts" : ""}`, () => {
  for (const seed of shifted ? SEEDS.slice(0, 2) : SEEDS) {
    turns.clear(); if (shifted) assert.ok(shiftLots(seed, 62) > 3000);
    // Flood from the centre; margin allows routes that wander outside the inner area.
    const R = 420, IN = 150, W = 2 * R + 1, seen = new Uint8Array(W * W);
    const c = safeSpot(seed, 0, 0), q = [[c.x, c.z]];
    seen[(c.z + R) * W + c.x + R] = 1;
    while (q.length) {
      const [x, z] = q.pop();
      for (const [a, b] of [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]]) {
        if (Math.abs(a) > R || Math.abs(b) > R) continue;
        const k = (b + R) * W + a + R;
        if (seen[k] || blocked(columnAt(seed, a, b))) continue;
        seen[k] = 1; q.push([a, b]);
      }
    }
    let open = 0, missed = 0;
    for (let x = -IN; x <= IN; x++) for (let z = -IN; z <= IN; z++) {
      if (blocked(columnAt(seed, x, z))) continue;
      open++; if (!seen[(z + R) * W + x + R]) missed++;
    }
    assert.equal(missed, 0, `seed ${seed}: ${missed}/${open} unreachable`);
  }
  turns.clear();
});
test("boxes stay in their chunk and reproduce the layout", () => {
  let most = 0;
  for (const [cx, cz] of [[0, 0], [-1, -1], [-900, 733], [1250, -1250], ...["holes", "manila", "blackout", "arches"].map((a) => { const v = findArea(77, a, 3, 3); return [v.x >> 4, (v.z >> 4) - (a === "manila" ? 1 : 0)]; })]) {
    const g = new Map(), bs = chunkBoxes(77, cx, cz); most = Math.max(most, bs.length);
    for (const [a, b, c, d, e, f, k] of bs) for (let x = a; x <= d; x++) for (let y = b; y <= e; y++) for (let z = c; z <= f; z++) {
      assert.ok(x >> 4 === cx && z >> 4 === cz); g.set(`${x},${y},${z}`, k);
    }
    for (let x = cx * 16; x < cx * 16 + 16; x++) for (let z = cz * 16; z < cz * 16 + 16; z++) {
      const column = columnAt(77, x, z), { shape } = column, at = (y) => g.get(`${x},${y},${z}`);
      const solid = (a, b) => columnAt(77, a, b).shape === "wall";
      const low = at(FLOOR + 1) ?? "", high = at(CEILING - 1) ?? "";
      if (shape === "wall") for (let y = FLOOR + 1; y < CEILING; y++) assert.match(at(y), column.manila ? /^manila_wall$/ : column.pale ? /^wall_pale/ : /^wall/);
      else if (column.manila) assert.match(low, column.manila.door ? /^door(_frame\|.*wood=true|\|)/ : /^(|(table|chair|moulding|radio).*)$/);
      else if (column.framed) assert.match(low, /^door_frame/);
      else assert.ok(low.startsWith(skirtingAt(solid, x, z)) && !/^wall/.test(low));
      if (!column.manila) assert.match(high, { air: /^$/, wall: /^wall/, lintel: /^wall/, arch: /^wall_pale/ }[shape]);
      if (shape === "arch") assert.match(at(FLOOR + 3), /^arch/, "wall shows above every arch");
      if (shape !== "wall") for (const y of [FLOOR + 1, FLOOR + 2]) assert.doesNotMatch(at(y) ?? "", /wall/, "doorways stay walkable");
      if (column.hole) { for (let y = FLOOR; y > FLOOR - PIT_DEPTH; y--) assert.equal(at(y), "air"); assert.equal(at(FLOOR - PIT_DEPTH), "plenum"); assert.ok(!low); }
      else assert.ok(at(FLOOR) !== "air" && at(FLOOR - 1) === "plenum");
      assert.equal(at(FLOOR).startsWith("fluid"), column.soak === POOLS); assert.equal(at(FLOOR).startsWith("carpet_soaked"), column.soak > 0 && column.soak < POOLS); if ((x + z) % 5 === 0) for (let y = FLOOR; y <= CEILING; y++) assert.equal(keyAt(77, x, y, z), at(y) || "air");
      if (column.manila && column.manila.depth === 2 && shape === "air") assert.match(high, /^moulding\|top=true/);
      assert.match(at(CEILING), lampKey(column) ? new RegExp(`^${lampKey(column).replace("|", "\\|")}$`) : shape === "wall" ? /^ceiling_edge$/ : column.manila ? /^wall_pale/ : /^ceiling/);
      assert.ok(at(FLOOR) && at(CEILING + 1));
    }
    assert.equal(bs.at(-1)[1], CEILING + 2);
  }
  console.log("largest chunk:", most, "fills");
});
test("light colours: mostly warm, some of each, dark areas unlit", () => {
  const n = { off: 0, warm: 0, cool: 0, green: 0 };
  for (const s of SEEDS) for (let i = -60; i < 60; i++) for (let j = -60; j < 60; j++) {
    const c = cellCentre(s, i * 7 + 5, j * 7 + 5), { tint, light, half } = columnAt(s, c.x, c.z);
    if (c.zone === "manila") continue;
    n[tint]++; assert.equal(half, 0); assert.equal(light === "off", tint === "off");
    if (c.zone === "dark") assert.equal(tint, "off");
  }
  const lit = n.warm + n.cool + n.green;
  console.log("tubes:", JSON.stringify(n));
  assert.ok(n.warm / lit > 0.55 && n.cool / lit > 0.08 && n.green / lit > 0.08);
});
test("damp carpet fades in: no sudden jumps between blocks", () => {
  let worst = 0, soaked = 0, dry = 0, total = 0, sum = 0;
  for (const s of SEEDS) for (let x = -150; x < 150; x++) for (let z = -150; z < 150; z++) {
    const w = columnAt(s, x, z).wet; total++; if (w === 0) dry++; if (w >= 12) soaked++;
    for (const v of [columnAt(s, x + 1, z).wet, columnAt(s, x, z + 1).wet]) { worst = Math.max(worst, Math.abs(v - w)); sum += Math.abs(v - w); }
  }
  console.log(`damp: worst step ${worst}/${WET_LEVELS}, mean ${(sum / total / 2).toFixed(2)}, dry ${(dry / total * 100) | 0}%, soaked ${(soaked / total * 100).toFixed(1)}%`);
  assert.ok(worst <= 6 && soaked > 0 && dry / total > 0.3);
});
test("blackout fluid: only there, shallow, and whatever stands on a corner is the same for all four blocks around it", () => {
  const n = { dry: 0, puddles: 0, fluid: 0 }, mixes = new Set(), corner = (c, k) => Math.floor(c.soak / 3 ** k) % 3; let steps = 0;
  for (const s of SEEDS) for (let x = -260; x < 260; x++) { let last = null; for (let z = -260; z < 260; z++) {
    const c = columnAt(s, x, z), before = last; last = c;
    if (areaAt(s, x, z) !== "dark") { assert.equal(c.soak + c.depth, 0); if (before) assert.ok(!corner(before, 2) && !corner(before, 3), "dry where the zone ends"); continue; }
    n[c.soak === POOLS ? "fluid" : c.soak ? "puddles" : "dry"]++; mixes.add(c.soak); assert.equal(c.depth > 0, c.soak === POOLS); assert.ok(c.depth <= DEPTHS);
    if (before) { assert.equal(corner(before, 2), corner(c, 0)); assert.equal(corner(before, 3), corner(c, 1)); if (before.depth && c.depth) steps = Math.max(steps, Math.abs(before.depth - c.depth)); }
    const east = columnAt(s, x + 1, z); if (areaAt(s, x + 1, z) === "dark") { assert.equal(corner(c, 1), corner(east, 0)); assert.equal(corner(c, 3), corner(east, 2)); } else assert.ok(!corner(c, 1) && !corner(c, 3));
  } }
  const all = n.dry + n.puddles + n.fluid, share = (k) => n[k] / all * 100;
  console.log(`blackout floor: ${share("dry").toFixed(0)}% carpet, ${share("puddles").toFixed(0)}% puddles, ${share("fluid").toFixed(0)}% under fluid; ${mixes.size} mixes, deepest step ${steps}`);
  assert.ok(share("fluid") > 8 && share("puddles") > 10 && mixes.size > 40 && steps <= 2);
});
test("open areas: one enormous room, nothing holding the ceiling up", () => {
  const across = [];
  for (const s of SEEDS) for (let n = 0; n < 12; n++) {
    const v = findArea(s, "open", n * 173 - 1000, n * -211 + 900); let x0 = v.x, x1 = v.x, z0 = v.z, z1 = v.z; const open = (x, z) => { const c = cellAt(s, x, z); return zoneOf(s, c.i, c.j) === "open"; };
    while (open(x0 - 1, v.z)) x0--; while (open(x1 + 1, v.z)) x1++; while (open(v.x, z0 - 1)) z0--; while (open(v.x, z1 + 1)) z1++; across.push(Math.min(x1 - x0, z1 - z0) + 1);
    for (let x = v.x - 45; x <= v.x + 45; x++) for (let z = v.z - 45; z <= v.z + 45; z++) assert.equal(columnAt(s, x, z).shape, "air");
    let walls = 0, gaps = 0; for (let x = v.x - 45; x <= v.x + 45; x++) { let z = v.z; while (z > z0) z--; columnAt(s, x, z).shape === "wall" ? walls++ : gaps++; } if (z1 - z0 < 115) assert.ok(gaps > 0 && walls > gaps, "walls around it, with ways through");
  }
  console.log(`open rooms: ${Math.min(...across)} to ${Math.max(...across)} blocks across`); assert.ok(Math.min(...across) > 95);
});
test("ceiling tiles are two blocks square, and whole", () => {
  const g = new Map(); for (let cx = -14; cx < 14; cx++) for (let cz = -14; cz < 14; cz++) for (const [a, b, c, d, , f, k] of chunkBoxes(77, cx, cz)) if (b === CEILING) for (let x = a; x <= d; x++) for (let z = c; z <= f; z++) g.set(`${x},${z}`, k);
  let whole = 0; for (const [at, k] of g) { const [x, z] = at.split(",").map(Number); if (k.startsWith("ceiling|")) assert.ok(k.endsWith(`part=${(x & 1) + 2 * (z & 1)}`)); if (k.startsWith("light")) assert.equal(columnAt(77, x, z).manila ? columnAt(77, x, z).half : x & 1, columnAt(77, x, z).half, "lights line up with the tiles");
    const m = /tile=(missing|vent)/.exec(k); if (m) { whole++; for (let n = 0; n < 4; n++) assert.equal(g.get(`${(x & ~1) + (n & 1)},${(z & ~1) + (n >> 1)}`), `ceiling|tile=${m[1]},part=${n}`); } }
  assert.ok(whole > 40, `${whole}`);
});
test("the radio is where the music comes from", () => {
  for (const s of SEEDS) { const v = findArea(s, "manila", 5, 5), r = radioAt(s, v.x, v.z); assert.equal(columnAt(s, r.x, r.z).manila.item, "radio"); assert.ok(Math.hypot(r.x - v.x, r.z - v.z) < 16); }
  const v = findArea(77, "open", 5, 5); assert.equal(radioAt(77, v.x, v.z), undefined);
});
test("skirting: right sides, wraps corners, meets the next block", () => {
  const wall = (...cells) => (x, z) => cells.some(([a, b]) => a === x && b === z);
  assert.equal(skirtingAt(wall([0, -1]), 0, 0), "skirting|n=true,nw=true,ne=true");       // wall to the north
  assert.equal(skirtingAt(wall([1, 0]), 0, 0), "skirting|e=true,ne=true,se=true");        // wall to the east
  assert.equal(skirtingAt(wall([-1, -1]), 0, 0), "skirting|nw=true");           // outside corner
  assert.equal(skirtingAt(wall([5, 5]), 0, 0), "");
  const solid = (x, z) => columnAt(77, x, z).shape === "wall";
  const has = (x, z, part) => skirtingAt(solid, x, z).split(/[|,]/).includes(`${part}=true`);
  for (let x = -80; x < 80; x++) for (let z = -80; z < 80; z++) {       // no gaps where blocks join
    if (!solid(x, z) && !solid(x + 1, z)) { assert.equal(has(x, z, "ne"), has(x + 1, z, "nw")); assert.equal(has(x, z, "se"), has(x + 1, z, "sw")); }
    if (!solid(x, z) && !solid(x, z + 1)) { assert.equal(has(x, z, "sw"), has(x, z + 1, "nw")); assert.equal(has(x, z, "se"), has(x, z + 1, "ne")); }
  }
});
test("every kind of area and detail turns up", () => {
  const zones = {}, keys = {};
  for (const s of SEEDS) for (let i = -100; i < 100; i++) for (let j = -100; j < 100; j++) { const z = zoneOf(s, i, j); zones[z] = (zones[z] ?? 0) + 1; }
  let most = 0, sum = 0, chunks = 0;
  for (const s of SEEDS) for (let x = -12; x < 12; x++) for (let z = -12; z < 12; z++) {
    const bs = chunkBoxes(s, x, z); most = Math.max(most, bs.length); sum += bs.length; chunks++;
    for (const b of bs) { const k = b[6].replace(/^(skirting).*?(,socket)?(=.)?$/, "$1$2"); keys[k] = (keys[k] ?? 0) + (b[3] - b[0] + 1) * (b[5] - b[2] + 1); }
  }
  console.log("zones %:", JSON.stringify(Object.fromEntries(Object.entries(zones).map(([k, v]) => [k, +(v / 1600).toFixed(1)]))));
  console.log(`fills per chunk: mean ${(sum / chunks) | 0}, most ${most}`);
  console.log("per chunk:", Object.entries(keys).filter(([k]) => /missing|vent|debris|socket|stain|crack|ghost|bubble|scuff|tide|arch|frame/.test(k)).map(([k, v]) => `${k} ${(v / chunks).toFixed(2)}`).join(", "));
  // Marks are the exception: nearly every wall and tile should be clean.
  const share = (kind, dirty) => { let a = 0, b = 0; for (const [k, v] of Object.entries(keys)) if (kind.test(k)) { b += v; if (dirty.test(k)) a += v; } return a / b; };
  const walls = share(/^wall(_base)?\|/, /stain|tide|crack|scuff|bubble|ghost/), tiles = share(/^ceiling\|/, /stain|crack|missing/);
  console.log(`marked: walls ${(walls * 100).toFixed(1)}%, ceiling ${(tiles * 100).toFixed(1)}%`);
  assert.ok(walls > 0.001 && walls < 0.01 && tiles < 0.01);
  for (const z of ["halls", "rooms", "open", "holes", "manila", "pillars", "dark"]) assert.ok(zones[z] > 0, z);
  for (const k of ["debris", "skirting,socket", "ceiling|tile=vent,part=0", "ceiling|tile=missing,part=3", "wall|wear=ghost", "wall|wear=stain3", "arch|side=e", "door_frame|side=s,top=true", "fluid|depth=1", "fluid|depth=3", "air"]) assert.ok(keys[k] > 0, k);
});
test("long stains line up from the ceiling down", () => {
  const g = new Map(); let runs = 0;
  for (let cx = -14; cx < 14; cx++) for (let cz = -14; cz < 14; cz++) for (const [a, b, c, d, e, f, k] of chunkBoxes(77, cx, cz))
    if (k.startsWith("wall|")) for (let x = a; x <= d; x++) for (let z = c; z <= f; z++) g.set(`${x},${b},${z}`, k);
  for (const [at, k] of g) if (k === "wall|wear=stain1") {
    const [x, y, z] = at.split(",").map(Number); runs++;
    assert.equal(y, CEILING - 1); assert.equal(g.get(`${x},${y - 1},${z}`), "wall|wear=stain2"); assert.equal(g.get(`${x},${y - 2},${z}`), "wall|wear=stain3");
  }
  assert.ok(runs > 10);
});
test("one mark at a time: most rooms are clean", () => {
  const at = new Map();
  for (const s of SEEDS) for (let cx = -12; cx < 12; cx++) for (let cz = -12; cz < 12; cz++) for (const [a, , c, d, , f, k] of chunkBoxes(s, cx, cz))
    if (/^wall.*(stain|tide|crack|scuff|bubble|ghost)|^ceiling.*(stain|crack)/.test(k)) for (let x = a; x <= d; x++) for (let z = c; z <= f; z++) at.set(`${s},${x},${z}`, 1);
  const tally = {}; let rooms = 0;
  for (const s of SEEDS) for (let x = -180; x < 180; x += 9) for (let z = -180; z < 180; z += 9) {
    let n = 0; for (let a = 0; a < 9; a++) for (let b = 0; b < 9; b++) n += at.get(`${s},${x + a},${z + b}`) ?? 0;
    tally[n] = (tally[n] ?? 0) + 1; rooms++;
  }
  console.log("marks per room-sized area:", JSON.stringify(Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, `${(v / rooms * 100).toFixed(1)}%`]))));
  assert.ok(tally[0] / rooms > 0.5 && (tally[0] + tally[1]) / rooms > 0.9);
});
test("arrival spots are always safe to stand on", () => {
  for (const s of SEEDS) for (let n = 0; n < 5000; n++) {
    const c = safeSpot(s, (n * 7919) % 40000 - 20000, (n * 104729) % 40000 - 20000), column = columnAt(s, c.x, c.z);
    assert.ok(column.shape === "air" && !blocked(column) && !column.manila);
  }
});
test("holes: tidy square pits in a room with a way in, and no two rooms the same", () => {
  const kinds = new Set(), sizes = {}, gaps = {}; let fewest = 99, most = 0;
  for (const s of SEEDS) for (let n = 0; n < 24; n++) {
    const v = findArea(s, "holes", n * 173 - 2000, n * -211 + 1500), H = (x, z) => columnAt(s, x, z).hole, turned = v.yaw === -90;
    const on = (across, along) => (turned ? [v.x + along, v.z + across] : [v.x + across, v.z + along]);
    const pits = [], z0 = cellAt(s, ...on(0, 7)), mine = (x, z) => { const c = cellAt(s, x, z); return Math.floor(c.i / 5) === Math.floor(z0.i / 5) && Math.floor(c.j / 5) === Math.floor(z0.j / 5); };
    for (let across = -36; across < 36; across++) for (let along = 0; along < 44; along++) {
      const [x, z] = on(across, along); if (!mine(x, z) || !H(x, z) || H(x - 1, z) || H(x, z - 1)) continue;
      let size = 1; while (H(x + size, z)) size++;
      for (let a = -1; a <= size; a++) for (let b = -1; b <= size; b++) assert.equal(H(x + a, z + b), a >= 0 && b >= 0 && a < size && b < size, "square, with floor all round");
      for (let a = -2; a <= size + 1; a++) for (let b = -2; b <= size + 1; b++) assert.notEqual(columnAt(s, x + a, z + b).shape, "wall", "two clear blocks beside every wall");
      pits.push([across, along, size]);
    }
    assert.ok(pits.length >= 6 && new Set(pits.map((q) => q[2])).size === 1, `${pits.length} pits`);
    fewest = Math.min(fewest, pits.length); most = Math.max(most, pits.length); sizes[pits[0][2]] = (sizes[pits[0][2]] ?? 0) + 1;
    kinds.add(JSON.stringify([turned, pits]));
    for (let along = 0; along < 4; along++) assert.equal(columnAt(s, ...on(0, along)).shape, "air", "clear view through the gap");
  }
  console.log(`hole rooms: ${kinds.size} different of 96 looked at, ${fewest} to ${most} pits, sizes ${JSON.stringify(sizes)}`);
  assert.ok(kinds.size > 60 && most > 24 && fewest < 12 && Object.keys(sizes).length === 2);
});
test("shafts are closed on every side, across chunk edges too", () => {
  let edges = 0;
  for (const s of SEEDS) for (let n = 0; n < 6; n++) {
    const v = findArea(s, "holes", n * 173 - 2000, n * -211 + 1500), deep = new Map();
    const solid = (x, z) => { const k = `${x >> 4},${z >> 4}`; if (!deep.has(k)) deep.set(k, chunkBoxes(s, x >> 4, z >> 4).some((b) => b[6] === "plenum" && b[1] === FLOOR - PIT_DEPTH && b[4] === FLOOR - 1)); return deep.get(k); };
    for (let x = v.x - 32; x < v.x + 40; x++) for (let z = v.z - 32; z < v.z + 40; z++) if (columnAt(s, x, z).hole) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if (!columnAt(s, x + a, z + b).hole) { assert.ok(solid(x + a, z + b)); if (x + a >> 4 !== x >> 4 || z + b >> 4 !== z >> 4) edges++; }
  }
  assert.ok(edges > 20, `${edges}`);
});
test("waking up: against a plain wall, in the same room, near the holes but not beside them", () => {
  const near = []; let facing = 0;
  for (const s of SEEDS) for (let n = 0; n < 30; n++) {
    const v = findArea(s, "holes", n * 173 - 2000, n * -211 + 1500), pits = [];
    for (let x = v.x - 40; x < v.x + 45; x++) for (let z = v.z - 40; z < v.z + 45; z++) if (columnAt(s, x, z).hole) pits.push([x, z]);
    const from = pits.sort((a, b) => Math.hypot(a[0] - v.x, a[1] - v.z) - Math.hypot(b[0] - v.x, b[1] - v.z))[0], w = wakeSpot(s, ...from, (n % 7) / 7), c = columnAt(s, Math.floor(w.x), Math.floor(w.z));
    assert.ok(c.shape === "air" && !c.hole);
    const look = [-Math.sin(w.yaw * Math.PI / 180), Math.cos(w.yaw * Math.PI / 180)], back = [w.x - Math.floor(w.x) - 0.5, w.z - Math.floor(w.z) - 0.5].map((d) => Math.sign(Math.round(d * 100)));
    assert.equal(columnAt(s, Math.floor(w.x) + back[0], Math.floor(w.z) + back[1]).shape, "wall", "back to a wall");
    assert.ok(look[0] * back[0] + look[1] * back[1] < -0.7, "facing out");
    const d = pits.map(([x, z]) => [Math.hypot(x + 0.5 - w.x, z + 0.5 - w.z), ((x + 0.5 - w.x) * look[0] + (z + 0.5 - w.z) * look[1]) / Math.hypot(x + 0.5 - w.x, z + 0.5 - w.z)]);
    near.push(Math.min(...d.map((q) => q[0]))); if (d.some((q) => q[0] < 16 && q[1] > 0.8)) facing++;
  }
  console.log(`wake-up spots: ${Math.min(...near).toFixed(1)} to ${Math.max(...near).toFixed(1)} blocks from the nearest hole; holes in view ${facing} of ${near.length}`);
  assert.ok(Math.min(...near) >= 2 && Math.max(...near) < 16 && facing > near.length * 0.9);
});
test("goto finds every area, stands somewhere safe, and faces the right way", () => {
  const ahead = { "0": [0, 1], "-90": [1, 0], "180": [0, -1], "90": [-1, 0] };
  for (const s of SEEDS) for (const [i, j] of Array.from({ length: 60 }, (_, n) => [n * 97 - 2600, n * -71 + 1900])) for (const area of AREAS) {
    const v = findArea(s, area, i, j), at = columnAt(s, v.x, v.z), [dx, dz] = ahead[v.yaw];
    assert.ok(at.shape === "air" && !blocked(at), `${area} ${s}`);
    const view = Array.from({ length: 14 }, (_, n) => columnAt(s, v.x + dx * (n + 1), v.z + dz * (n + 1)));
    const near = []; for (let a = -3; a <= 3; a++) for (let b = 1; b < 14; b++) near.push(columnAt(s, v.x + dx * b + dz * a, v.z + dz * b + dx * a));
    if (area === "holes") { let seen = 0; for (let a = -30; a <= 30; a++) for (let b = 1; b < 24; b++) seen += columnAt(s, v.x + dx * b + dz * a, v.z + dz * b + dx * a).hole; assert.ok(seen > 8); }
    else if (area === "manila") assert.ok(view[2].manila?.door && view[3].manila?.door && view.slice(4, 10).every((c) => c.manila && c.shape === "air"));
    else if (area === "arches") assert.ok(near.some((c) => c.shape === "arch") && areaAt(s, v.x, v.z) !== "dark");
    else if (area === "exit") assert.ok(view[1].shape === "air" && view[2].thin && at.shape === "air", "facing the way out");
    else if (area === "crate" || area === "almond_water") assert.equal(view[0].thing, area === "crate" ? "crate" : "almond_bottle");
    else assert.equal(areaAt(s, v.x, v.z), area === "blackout" ? "dark" : area);
  }
});
test("a shift reports exactly the blocks that change, and leaves stable places alone", () => {
  const grid = (seed, x, z) => { const g = new Map(); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [x0, y0, z0, x1, y1, z1, k] of chunkBoxes(seed, (x >> 4) + a, (z >> 4) + b)) if (y0 >= FLOOR && y1 <= CEILING) for (let i = x0; i <= x1; i++) for (let y = y0; y <= y1; y++) for (let l = z0; l <= z1; l++) g.set(`${i},${y},${l}`, k); return g; };
  let moved = 0, tried = 0; const kinds = new Set();
  for (let n = 0; n < 60; n++) {
    const seed = SEEDS[n % 4], c = cellCentre(seed, n * 131 - 4000, n * 77 - 2000), { i, j } = cellAt(seed, c.x, c.z);
    if (!canShift(seed, i, j)) { assert.ok(true); continue; }
    const before = grid(seed, c.x, c.z), changes = shiftCell(seed, c.x, c.z), after = grid(seed, c.x, c.z);
    for (const { x, y, z, key } of changes) key === "air" ? before.delete(`${x},${y},${z}`) : before.set(`${x},${y},${z}`, key);
    for (const g of [before, after]) for (const [at, k] of g) if (k === "air") g.delete(at);
    assert.deepEqual([...before].sort(), [...after].sort());
    tried++; if (changes.length) { moved++; kinds.add(c.zone); }
  }
  console.log(`shifts: ${moved} of ${tried} changed something, in ${[...kinds]}`);
  assert.ok(moved > tried * 0.5 && kinds.size >= 3); turns.clear();
  for (const s of SEEDS) for (const area of ["holes", "manila"]) { const v = findArea(s, area, 0, 0), c = cellAt(s, v.x + (v.yaw === -90 ? 7 : 0), v.z + (v.yaw === 0 ? 7 : 0)); assert.ok(!canShift(s, c.i, c.j)); }
});
test("goto finds the closest place, and skips the ones it is told to", () => {
  for (const s of SEEDS) for (const area of AREAS) for (const [x, z] of [[0, 0], [-1700, 930]]) {
    const far = (v) => Math.hypot(v.x - x, v.z - z), first = findArea(s, area, x, z), seen = [];
    findArea(s, area, x, z, (v) => { seen.push(far(v)); return false; }); // refuse everything: it looks everywhere
    assert.equal(far(first), Math.min(...seen), area);
    const next = findArea(s, area, x, z, (v) => Math.hypot(v.x - first.x, v.z - first.z) > 40);
    assert.ok(next && far(next) >= far(first) && Math.hypot(next.x - first.x, next.z - first.z) > 40, area);
  }
});
test("a reset changes everything except the area around you, and the two join up", () => {
  turns.clear();
  const all = (s, [x, z]) => { const out = []; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) out.push(JSON.stringify(chunkBoxes(s, x + a, z + b))); return out; };
  const area = ([x, z]) => ({ x0: (x - 4) * 16, z0: (z - 4) * 16, x1: (x + 5) * 16, z1: (z + 5) * 16 });
  // Again and again: on the same spot, a few steps on, level with an old one, somewhere else; starting in different kinds of area.
  for (const [n, name] of ["manila", "holes", "open", "blackout", "holes", "manila", "holes"].entries()) {
    let s = 100 + n; const at = findArea(s, name, n * 900, -500), c = [at.x >> 4, at.z >> 4];
    for (const [step, spot] of [c, c, [c[0] + 3, c[1] - 2], [c[0] + 40, c[1] - 2], [c[0] + 38, c[1] + 5], [900, 900]].entries()) {
      for (let k = -9; k < 9; k++) shiftCell(s, spot[0] * 16 + k * 9, spot[1] * 16 + k * 5);
      const before = all(s, spot), beyond = all(s, [spot[0] + 20, spot[1] + 20]);
      startOver(s, [area(spot)]); s = 5000 * (n + 1) + step;
      assert.deepEqual(all(s, spot), before, `${name} ${step}`);
      const now = all(s, [spot[0] + 20, spot[1] + 20]); assert.ok(now.filter((b, k) => b !== beyond[k]).length > 78, "new further on");
    }
    // Walk out of the area that stayed: there is a way, on every side.
    const [x0, z0] = [900 * 16 + 8, 900 * 16 + 8], R = 150, from = safeSpot(s, x0, z0), seen = new Set([`${from.x},${from.z}`]), todo = [[from.x, from.z]], sides = new Set();
    while (todo.length) { const [x, z] = todo.pop(); for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const [u, v] = [x + dx, z + dz], k = `${u},${v}`; if (seen.has(k)) continue; seen.add(k);
      if (Math.max(Math.abs(u - x0), Math.abs(v - z0)) > R) { sides.add(`${dx},${dz}`); continue; } const q = columnAt(s, u, v); if (q.shape !== "wall" && !q.hole) todo.push([u, v]); } }
    assert.equal(sides.size, 4); assert.ok(eras.length <= 2, "forgets old resets");
    startOver(s, []); assert.equal(eras.length + turns.size, 0);
  }
});
test("ways out are real walls, two blocks wide, open to both sides, and stay put; things stand on open floor", () => {
  turns.clear();
  for (const s of SEEDS) {
    let exits = 0, bottles = 0, crates = 0; const R = 220;
    for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) {
      const wall = exitIn(s, i, j), thing = thingIn(s, i, j);
      if (wall.length) { exits++; assert.equal(wall.length, 2); assert.ok(!canShift(s, i, j));
        for (const { side, x, z } of wall) { const c = columnAt(s, x, z), [dx, dz] = side ? [0, 1] : [1, 0]; assert.ok(c.thin && c.shape === "wall"); assert.equal(keyAt(s, x, FLOOR + 1, z), "thin_wall|low=true"); assert.equal(keyAt(s, x, CEILING - 1, z), "thin_wall|low=false");
          for (const d of [-1, 1]) assert.notEqual(columnAt(s, x + dx * d, z + dz * d).shape, "wall", "can be walked into"); } }
      if (thing) { const c = columnAt(s, thing.x, thing.z); if (!c.thing) { assert.ok(c.depth, "only fluid keeps things away"); continue; }
        assert.ok(c.shape === "air" && !c.hole && !c.manila); assert.equal(keyAt(s, thing.x, FLOOR + 1, thing.z), thing.kind); if (thing.kind === "crate") crates++; else bottles++; }
    }
    const every = (n) => Math.sqrt((2 * R * 7) ** 2 / n); assert.ok(every(exits) > 190 && every(exits) < 330 && every(bottles) > 60 && every(bottles) < 120 && every(crates) > 90 && every(crates) < 170, `${every(exits)} ${every(bottles)} ${every(crates)}`);
  }
});
