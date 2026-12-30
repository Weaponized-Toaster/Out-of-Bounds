// Runs the real flashlight.js against a tiny fake of the game: a dark room, one person, and what is in their hands.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
const src = `
export class MolangVariableMap { v = {}; setFloat(k, x) { if (!Number.isFinite(x)) throw new Error(k); this.v[k.split('.')[1]] = x; } }
let tick = 0; const jobs = [], props = {}; export const h = {};
export const EquipmentSlot = { Mainhand: "Mainhand", Offhand: "Offhand" }, GameMode = { Creative: "Creative", Survival: "Survival" };
export const world = { getDynamicProperty: (k) => props[k], setDynamicProperty: (k, v) => { props[k] = v; }, afterEvents: { itemUse: { subscribe: (f) => { h.use = f; } } } };
export const system = { get currentTick() { return tick; }, runTimeout: (f, n) => jobs.push([tick + n, f]) };
export function step() { tick++; for (let k = jobs.length - 1; k >= 0; k--) if (jobs[k][0] <= tick) jobs.splice(k, 1)[0][1](); }`;
const gfx = `export const ambient = new Map(); export const getPlayerLighting = (b, p) => ({ setAmbientIlluminance: (v) => ambient.set(p.id + b.id, v), resetAmbientIlluminance: () => ambient.delete(p.id + b.id) });`;
const data = (s) => "data:text/javascript," + encodeURIComponent(s), url = data(src), gfxUrl = data(gfx);
registerHooks({ resolve: (s, c, next) => (s === "@minecraft/server" ? { url, shortCircuit: true } : s === "@minecraft/server-graphics" ? { url: gfxUrl, shortCircuit: true } : next(s, c)) });
const mc = await import("@minecraft/server");
const { ambient } = await import("@minecraft/server-graphics");
const F = await import("../BP/scripts/flashlight.js"), B = await import("../BP/scripts/beams.js"), W = await import("../BP/scripts/walls.js");
const cave = () => ({ id: "minecraft:overworld", level: 0, biome: "plains", sounds: [], getLightLevel() { return this.level; }, getBlock() { return { typeId: "backrooms:wallpaper" }; }, getBiome() { return { id: this.biome }; }, models: new Set(), getEntities() { return [...this.models]; }, spawned: 0, spawnEntity(type, at) { const all = this.models, e = { typeId: type, id: `m${++this.spawned}`, at, props: {}, isValid: true, teleport(l) { e.at = l; }, setProperty(k, v) { assert.ok(Number.isFinite(v)); e.props[k.slice(10)] = v; }, remove() { e.isValid = false; all.delete(e); } }; all.add(e); return e; }, playSound(id) { this.sounds.push(id); } });
const item = (typeId, amount = 1) => { const props = {}, charge = { damage: 0, maxDurability: 120 }; return { typeId, amount, getComponent: () => charge, getDynamicProperty: (k) => props[k], setDynamicProperty: (k, v) => { props[k] = v; }, charge }; };
let made = 0;
function person(room, held) {
  const p = { id: `p${made++}`, isValid: true, isSneaking: false, mode: "Survival", dimension: room, location: { x: 2.5, y: 65, z: 5.5 }, view: { x: 1, y: 0, z: 0 }, hand: { Mainhand: held }, bag: [], bar: [], graphicsMode: "Deferred", hidden: new Set() };
  Object.assign(p, { setPropertyOverrideForEntity: (e) => p.hidden.add(e), clearPropertyOverridesForEntity: (e) => p.hidden.delete(e), getHeadLocation: () => ({ ...p.location, y: p.location.y + 1.62 }), getViewDirection: () => p.view, getGameMode: () => p.mode, onScreenDisplay: { setActionBar: (m) => p.bar.push(m) },
    getComponent: (n) => n === "minecraft:equippable" ? { getEquipment: (s) => p.hand[s], setEquipment: (s, i) => { p.hand[s] = i; } } : { container: { get size() { return 9; }, getItem: (n) => p.bag[n], setItem: (n, i) => { p.bag[n] = i; } } } });
  return p;
}
const run = (n, ...who) => { for (let k = 0; k < n; k++) { mc.step(); who.forEach((p) => F.shine(p)); } };
const use = (p) => { run(10, p); mc.h.use({ source: p, itemStack: p.hand.Mainhand ?? item("minecraft:dirt") }); };
const torch = (share) => { const i = item("backrooms:flashlight"); if (share !== undefined) F.load(i, share); return i; };

const lit = (p) => ambient.size > 0 && F.isShining(p);

test("crafted without batteries, and batteries from the bag", () => {
  const p = person(cave(), torch());
  use(p); run(20, p); assert.ok(!lit(p)); assert.match(p.bar.pop(), /needs batteries/);
  p.isSneaking = true; use(p); assert.match(p.bar.pop(), /no batteries/);
  p.bag[4] = item("backrooms:batteries", 2); use(p); assert.equal(p.bag[4].amount, 1); assert.equal(p.hand.Mainhand.charge.damage, 0);
  use(p); assert.equal(p.bag[4].amount, 1, "full ones are not wasted"); assert.match(p.bar.pop(), /still full/);
  p.isSneaking = false; use(p); run(10, p); assert.ok(lit(p)); use(p); run(1, p); assert.ok(!lit(p), "off at once");
  p.hand.Mainhand.charge.damage = 60; p.isSneaking = true; use(p); assert.equal(p.bag[4], undefined, "the last ones"); assert.equal(p.hand.Mainhand.charge.damage, 0); F.dropLight(p.id);
});
test("their own light comes and goes with the beam", () => {
  const p = person(cave(), torch(1)); let changes = 0, was = false;
  for (let n = 0; n < 4000; n++) {
    if (Math.random() < .03) { mc.h.use({ source: p, itemStack: p.hand.Mainhand }); } if (Math.random() < .02) p.dimension.level = Math.random() * 16 | 0; if (Math.random() < .01) p.dimension.biome = "b" + (Math.random() * 3 | 0);
    run(1, p); assert.ok(ambient.size <= 1, "one place at a time"); assert.equal(ambient.size > 0, F.isShining(p)); if (was !== lit(p)) changes++; was = lit(p);
  }
  assert.ok(changes > 10, `${changes}`); F.dropLight(p.id); assert.equal(ambient.size, 0, "left the game");
});
test("only where it is dark", () => {
  const p = person(cave(), torch(1)); p.dimension.level = 12; use(p); run(20, p); assert.ok(!lit(p)); p.dimension.level = 3; run(20, p); assert.ok(lit(p)); p.dimension.level = 7; run(20, p); assert.ok(lit(p), "does not come and go"); p.dimension.level = 9; run(20, p); assert.ok(!lit(p));
  p.dimension.getLightLevel = () => { throw new Error("not loaded"); }; run(20, p); assert.ok(!lit(p)); F.dropLight(p.id);
});
test("put away, or in the other hand", () => {
  const p = person(cave(), torch(1)); use(p); run(20, p); const mine = p.hand.Mainhand; p.hand.Mainhand = item("minecraft:bread"); run(1, p); assert.ok(!lit(p)); run(300, p); assert.ok(!lit(p)); assert.equal(mine.charge.damage, 0, "uses nothing");
  p.hand.Offhand = mine; run(10, p); assert.ok(lit(p)); F.dropLight(p.id);
});
test("ten minutes of light, and then none", () => {
  const p = person(cave(), torch(1)); use(p); run(8, p); let ticks = 8, dark = 0, early = 0;
  for (; ticks < 13000 && !p.bar.length; ticks++) { run(1, p); if (!F.isShining(p)) { dark++; if (ticks < 11300) early++; } }
  assert.match(p.bar.pop(), /dead/); assert.ok(ticks >= 11990 && ticks <= 12010, `${ticks} ticks`); assert.equal(early, 0, "steady until the end"); assert.ok(dark > 5 && dark < 300, `${dark} ticks of faltering`);
  run(10, p); assert.ok(!lit(p)); use(p); run(10, p); assert.ok(!lit(p), "dead is dead"); p.mode = "Creative"; use(p); run(10, p); assert.ok(lit(p), "in creative it needs none"); F.dropLight(p.id);
  const q = person(cave(), torch(.5)); use(q); for (let n = 0; n < 40; n++) { run(90, q); use(q); } assert.ok(q.hand.Mainhand.charge.damage > 70, "switching it off and on does not save anything"); F.dropLight(q.id);
});
test("holding the button is one press", () => {
  const p = person(cave(), torch(1)); use(p); for (let n = 0; n < 30; n++) { run(4, p); mc.h.use({ source: p, itemStack: p.hand.Mainhand }); } assert.ok(lit(p));
  run(10, p); F.busy(p); mc.h.use({ source: p, itemStack: p.hand.Mainhand }); run(2, p); assert.ok(lit(p), "a door took that one"); F.dropLight(p.id);
});
test("everyone sees the beam, and its owner has no glare", () => {
  const room = cave(); let wall = true; // at x = 9
  room.getBlockFromRay = (o, d, { maxDistance }) => { if (d.y < -.9 && o.y - 66 < maxDistance) return { block: { location: { x: Math.floor(o.x), y: 65, z: Math.floor(o.z) } }, face: "Up", faceLocation: { x: o.x % 1, y: 1, z: o.z % 1 } }; const t = (9 - o.x) / d.x; return wall && t > 0 && t < maxDistance ? { block: { location: { x: 9, y: Math.floor(o.y + d.y * t), z: Math.floor(o.z + d.z * t) } }, face: "West", faceLocation: { x: 0, y: (o.y + d.y * t) % 1, z: (o.z + d.z * t) % 1 } } : undefined; };
  const watch = (p) => { p.saw = {}; p.spawnParticle = (id, at, m) => { const name = id.slice(10); p.saw[p.saw[name] ? name + "_fold" : name] = { at, ...m.v }; }; return p; };
  const p = watch(person(room, torch(1))), beside = watch(person(room)), ahead = watch(person(room)), behind = watch(person(room)), far = watch(person(room)), elsewhere = watch(person({ ...cave(), id: "minecraft:nether" })); for (const q of [p, beside, ahead, behind, far, elsewhere]) q.graphicsMode = "Fancy";
  beside.location = { x: 5, y: 65, z: 12 }; ahead.location = { x: 8, y: 65, z: 5.5 }; behind.location = { x: -3, y: 65, z: 5.5 }; far.location = { x: 2, y: 65, z: 90 };
  const all = [p, beside, ahead, behind, far, elsewhere], clear = () => all.forEach((q) => { q.saw = {}; });
  B.showBeams(all); assert.ok(all.every((q) => !Object.keys(q.saw).length), "still off"); use(p); run(10, p); B.showBeams(all);
  for (const q of [far, elsewhere]) assert.deepEqual(q.saw, {});
  assert.ok(p.saw.beam_own && !p.saw.beam && p.saw.beam_spot && !p.saw.beam_glare); assert.ok(p.saw.beam_own.life < beside.saw.beam.life && p.saw.beam_spot.light > beside.saw.beam_spot.light, "shorter, and as bright in all");
  const { beam, beam_spot: spot } = beside.saw; assert.ok(beam.dx > .95 && beam.light === 1); assert.ok(Math.abs(beam.at.x + beam.dx * beam.len - 9) < .01, "ends at the wall"); assert.ok(Math.abs(beam.at.x - beam.dx * beam.len - 2.9) < .01, "starts at the lamp");
  assert.ok(Math.abs(spot.at.x - 8.97) < .01 && spot.dx === -1 && Math.abs(spot.at.y - 66.62) < .01); assert.ok(ahead.saw.beam_glare.light > .6 && ahead.saw.beam_glare.light > beside.saw.beam_glare.light, "blinding from the front"); assert.ok(!behind.saw.beam_glare && behind.saw.beam_spot);
  const fold = beside.saw.beam_spot_fold; assert.ok(fold.dy === 1 && Math.abs(fold.at.y - 66.03) < .01 && fold.wide === spot.wide); assert.ok(Math.abs(fold.at.x - (9 + 0.62)) < .02, `as far behind the wall as the floor is below: ${fold.at.x}`); assert.ok(!beside.saw.beam_spot_fold_fold);
  wall = false; clear(); B.showBeams(all); assert.ok(beside.saw.beam && !beside.saw.beam_spot, "into nothing"); use(p); run(1, p); clear(); B.showBeams(all); assert.ok(all.every((q) => !Object.keys(q.saw).length), "off again"); F.dropLight(p.id);
});
test("the spot lies on the surface, whichever way you look", () => {
  // A room of 7 x 7 x 7 with walls all around, and a game that gets the depth of a side wrong as often as it can.
  const names = { x: ["East", "West"], y: ["Up", "Down"], z: ["South", "North"] };
  for (const wrong of [(k) => k, (k) => 1 - k, () => 0, () => 1]) for (const thin of [0, 0.25]) {
    const lo = 0 + thin, hi = 7 - thin; // thin: something a quarter of a block deep, standing out from each wall
    const room = cave(); room.getBlockFromRay = (o, d, { maxDistance }) => {
      let t = Infinity, axis; for (const a of "xyz") if (d[a]) { const n = ((d[a] > 0 ? hi : lo) - o[a]) / d[a]; if (n >= 0 && n < t) [t, axis] = [n, a]; }
      if (t > maxDistance) return undefined; const at = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, location = {}, faceLocation = {};
      for (const a of "xyz") { location[a] = Math.floor(a === axis ? at[a] + Math.sign(d[a]) * .01 : at[a]); if (thin === 0 && a === axis) location[a] = d[a] > 0 ? 7 : -1; faceLocation[a] = at[a] - location[a]; }
      faceLocation[axis] = wrong(faceLocation[axis]); return { block: { location }, face: names[axis][d[axis] > 0 ? 1 : 0], faceLocation }; };
    const p = person(room, torch(1)); p.graphicsMode = "Fancy"; let spots = []; p.spawnParticle = (id, at, m) => { if (id === "backrooms:beam_spot") spots.push({ at, ...m.v }); }; p.location = { x: 3.5, y: 2, z: 3.5 }; use(p); run(5, p);
    for (const [axis, sign] of [["x", 1], ["x", -1], ["y", 1], ["y", -1], ["z", 1], ["z", -1]]) {
      const v = { x: .11, y: .07, z: .13, [axis]: sign }, l = Math.hypot(v.x, v.y, v.z); p.view = { x: v.x / l, y: v.y / l, z: v.z / l }; spots = []; B.showBeams([p]);
      const { at, wide } = spots[0], off = sign > 0 ? hi - at[axis] : at[axis] - lo; // how far in front of the surface
      if (thin === 0) assert.ok(Math.abs(off - .03) < .001, `${axis}${sign}: ${off}`); else assert.ok(off > 0 && (wrong(.75) % 1 ? off < .04 : off < .3 || off < 1), `thin ${axis}${sign}: ${off}`);
      assert.equal(spots.length - 1, 0 + ["x", "y", "z"].filter((a) => a !== axis).reduce((n, a) => n + (at[a] - lo < wide) + (hi - at[a] < wide), 0), "folded around every corner it reaches"); assert.ok(spots.every((s) => Number.isFinite(s.at.x + s.at.y + s.at.z)));
    }
    F.dropLight(p.id);
  }
});
test("with Vibrant Visuals, models light the walls", () => {
  const room = cave(); // a wall at x = 9, a floor at y = 66, and nothing else
  room.getBlockFromRay = (o, d, { maxDistance }) => { if (d.y < -.9) return o.y - 66 < maxDistance ? { block: { location: { x: Math.floor(o.x), y: 65, z: Math.floor(o.z) } }, face: "Up", faceLocation: { x: o.x % 1, y: 1, z: o.z % 1 } } : undefined; const t = (9 - o.x) / d.x; return t > 0 && t < maxDistance ? { block: { location: { x: 9, y: Math.floor(o.y + d.y * t), z: Math.floor(o.z + d.z * t) } }, face: "West", faceLocation: { x: 0, y: (o.y + d.y * t) % 1, z: (o.z + d.z * t) % 1 } } : undefined; };
  const saw = []; const make = (held) => { const q = person(room, held); q.spawnParticle = (id) => saw.push([q.id, id]); return q; };
  const p = make(torch(1)), old = make(); old.graphicsMode = "Fancy"; const both = [p, old], lights = () => saw.filter(([, id]) => id === "backrooms:beam_light").map(([who]) => who);
  use(p); run(5, p); B.showBeams(both); const models = [...room.models]; assert.equal(models.length, 2, "the wall and the floor"); const flat = models.find((m) => m.props.shape === 0), fold = models.find((m) => m !== flat); assert.ok(flat && fold.props.shape >= 3 + 4 * 31 + 15 && fold.props.shape < 3 + 6 * 31, "the floor, cut off"); assert.ok(models.every((m) => m.props.power === 6 && m.props.wide > 1));
  assert.ok(models.every((m) => old.hidden.has(m) && !p.hidden.has(m))); assert.deepEqual([...new Set(lights())], [old.id], "particles for those without, models for the rest"); assert.ok(!saw.some(([who, id]) => who === p.id && id === "backrooms:beam_spot"), "no glow on top, which would be multiplied");
  p.location = { ...p.location, z: 8 }; run(1, p); B.showBeams(both); assert.deepEqual([...room.models], models, "the same ones, moved"); assert.ok(models.every((m) => Math.abs(m.at.z - 8) < .01));
  models[0].remove(); run(1, p); B.showBeams(both); assert.equal(room.models.size, 2, "replaced when lost");
  p.view = { x: -1, y: 0, z: 0 }; run(1, p); B.showBeams(both); assert.ok([...room.models].every((m) => m.props.power === 0), "nothing to light"); for (let n = 0; n < 45; n++) { run(1, p); B.showBeams(both); } assert.equal(room.models.size, 0, "and then gone"); p.view = { x: 1, y: 0, z: 0 }; run(1, p); B.showBeams(both); assert.equal(room.models.size, 2);
  const other = cave(); other.getBlockFromRay = room.getBlockFromRay; other.id = "minecraft:nether"; p.dimension = other; run(6, p); B.showBeams(both); assert.equal(room.models.size, 0, "left behind"); assert.equal(other.models.size, 2);
  B.showBeams([old]); assert.equal(other.models.size, 0, "left the game"); B.showBeams(both); assert.equal(other.models.size, 2); use(p); run(1, p); B.showBeams(both); assert.equal(other.models.size, 0, "off");
  p.graphicsMode = "Fancy"; use(p); run(5, p); B.showBeams(both); assert.equal(other.models.size, 0, "nobody needs them"); F.dropLight(p.id); W.dropWalls(p.id);
});
test("the models never pile up", () => {
  const room = cave(), sides = ["West", "East", "Up", "Down", "North", "South"]; // a closet: every side is close
  const lo = { x: 0, y: 64, z: 0 }, hi = { x: 3, y: 67, z: 3 };
  room.getBlockFromRay = (o, d, { maxDistance }) => { let t = Infinity, axis; for (const a of "xyz") if (Math.abs(d[a]) > 1e-9) { const n = ((d[a] > 0 ? hi : lo)[a] - o[a]) / d[a]; if (n >= 0 && n < t) [t, axis] = [n, a]; }
    if (t > maxDistance) return undefined; const at = { x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t }, location = {}, faceLocation = {}; for (const a of "xyz") { location[a] = a === axis ? (d[a] > 0 ? hi[a] : lo[a] - 1) : Math.floor(at[a]); faceLocation[a] = at[a] - location[a]; }
    return { block: { location }, face: sides["xyz".indexOf(axis) * 2 + (axis === "x" ? (d.x > 0 ? 0 : 1) : axis === "y" ? (d.y > 0 ? 1 : 0) : d.z > 0 ? 0 : 1)], faceLocation }; };
  const p = person(room, torch(1)); p.mode = "Creative"; p.spawnParticle = () => {}; p.location = { x: 1.5, y: 64, z: 1.5 }; use(p); run(5, p); let most = 0;
  for (let n = 0; n < 3000; n++) { const a = n / 7, b = Math.sin(n / 11) * 1.4; p.view = { x: Math.cos(a) * Math.cos(b), y: Math.sin(b), z: Math.sin(a) * Math.cos(b) }; run(1, p); B.showBeams([p]); most = Math.max(most, room.models.size); }
  assert.ok(most > 1 && most <= 3, `${most} at once`);
  // A game that refuses something, every single time.
  const real = room.spawnEntity; room.spawnEntity = function (...a) { const e = real.apply(this, a); e.setProperty = () => { throw new Error("no"); }; return e; }; [...room.models].forEach((m) => m.remove());
  for (let n = 0; n < 200; n++) { run(1, p); B.showBeams([p]); assert.equal(room.models.size, 0); } room.spawnEntity = real;
  // Strays, from before a reload.
  for (let n = 0; n < 50; n++) room.spawnEntity("backrooms:beam_light", p.location); for (let n = 0; n < 41; n++) { run(1, p); B.showBeams([p]); } assert.ok(room.models.size <= 3, `${room.models.size}`);
  use(p); run(1, p); B.showBeams([p]); assert.equal(room.models.size, 0, "off"); for (let n = 0; n < 9; n++) room.spawnEntity("backrooms:beam_light", p.location); for (let n = 0; n < 41; n++) { run(1, p); B.showBeams([p]); } assert.equal(room.models.size, 0, "strays go with the light off as well"); F.dropLight(p.id);
});
test("a folded light stops at its corner", async () => {
  const { readFile } = await import("node:fs/promises"); const all = JSON.parse(await readFile(new URL("../RP/models/entity/beam_light.geo.json", import.meta.url), "utf8"))["minecraft:geometry"]; assert.equal(all.length, 375);
  const V = (x, y, z) => ({ x, y, z }), ways = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, -1, 0), V(0, 0, 1), V(0, 0, -1)], dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z; const used = new Set();
  for (const n of ways) { assert.equal(W.shape(n, undefined, 0), n.x ? 0 : n.y ? 1 : 2);
    for (const c of ways) if (!dot(n, c)) for (const share of [-1, -.4, 0, .3, .62, 1]) { const id = W.shape(n, c, share); used.add(id); const { cubes } = all[id].bones[0]; assert.ok(cubes.length);
      for (const { origin: o, size: s } of cubes) for (const e of [0, 1]) { const p = V((o[0] + s[0] * e) / 16, (o[1] + s[1] * e) / 16, -(o[2] + s[2] * e) / 16); // the world has z the other way around
        assert.equal(dot(p, n) + 0, 0, "flat"); assert.ok(dot(p, c) >= Math.min(share, 15 / 16) - 1 / 16 - 1e-9, `${id}: in front of the corner`); assert.ok(Math.hypot(p.x, p.y, p.z) < 1.05); } } }
  assert.equal(used.size, 3 * 2 * 2 * 6);
});
test("the light stops where the wall does, and leaves lit rooms alone", () => {
  // A wall at x = 9 that ends at z = 7, and an empty hall behind it, up to x = 14.
  const room = cave(); room.getBlockFromRay = (o, d, { maxDistance }) => { for (const x of [9, 14]) { const t = (x - o.x) / d.x, z = o.z + d.z * t; if (!(t > 0 && t < maxDistance) || (x === 9 && z >= 7)) continue; const y = o.y + d.y * t; return { block: { location: { x, y: Math.floor(y), z: Math.floor(z) } }, face: "West", faceLocation: { x: 0, y: y - Math.floor(y), z: z - Math.floor(z) } }; } };
  // As in the game: a ray shorter than a block finds nothing.
  const ray = room.getBlockFromRay; room.getBlockFromRay = (o, d, q) => (q.maxDistance < 1 ? undefined : ray(o, d, q)); room.getBlock = ({ x, z }) => ({ typeId: x >= 14 || (x === 9 && z < 7) ? "backrooms:wallpaper" : "minecraft:air" });
  const p = person(room, torch(1)); p.spawnParticle = () => {}; const look = (z) => { p.location = { ...p.location, z }; run(1, p); B.showBeams([p]); return [...room.models].find((m) => m.props.power !== 0 || room.level)?.props; };
  use(p); run(5, p); const { wide } = look(0); for (let z = -3; z < 7 - wide - .3; z += .13) assert.equal(look(z).shape, 0, `whole at ${z}`);
  for (const z of [6.2, 6.9, 7 - wide * .8]) assert.equal(look(z).shape, W.shape({ x: -1, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, -(7 - z) / wide), `cut at ${z}`); assert.equal(look(20).shape, 0, "the wall behind");
  const at = []; for (const level of [0, 1, 3, 5]) { room.level = level; at.push(look(0).power); } assert.deepEqual(at, [6, 5, 3, 1]); room.level = 5; run(5, p); room.getLightLevel = ({ x }) => (x > 5 ? 12 : 0); assert.equal(look(0).power, 0, "a lit room, seen from the dark"); F.dropLight(p.id); W.dropWalls(p.id);
});
