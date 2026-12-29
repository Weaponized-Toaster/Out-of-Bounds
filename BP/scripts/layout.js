// Pure layout maths: no Minecraft imports, so it can be tested in Node.
// Every answer depends only on (seed, coordinates), so chunks can be built in
// any order and always line up.
//
// Blocks are named by key: "wall", or with states "wall|wear=crack,other=1".

export const FLOOR = 64;
export const CEILING = FLOOR + 5; // four blocks of air
export const WET_LEVELS = 15;
export const POOLS = 80; // Blackout Zones: every corner of a block is damp, puddled or under. 80 = all four under, so fluid
export const DEPTHS = 3; // of the fluid: at most ankle deep
/** Raise this (up to 16) whenever the layout changes: older chunks then clear and rebuild themselves. */
export const BUILD = 9;
/** Block that marks a finished chunk, hidden above the ceiling in its corner. */
export const MARKER = `subfloor|build=${BUILD}`;
const PITCH = 7; // average distance between wall lines
const ZONE = 5; // zone size, in cells
const VAST = 3; // open areas are this many zones across: over a hundred blocks
export const PIT_DEPTH = 120; // how far down a hole is built: about three seconds of falling, and nobody sees the bottom
const ROOM = 12; // outside width of the Manila Room: 8 of floor, and walls 2 thick
/** What each area can be asked for by name. */
export const AREAS = ["halls", "rooms", "open", "pillars", "holes", "arches", "blackout", "manila", "exit", "almond_water", "crate"];

/** @typedef {"n"|"e"|"s"|"w"} Side */
/** @typedef {"halls"|"rooms"|"open"|"holes"|"manila"|"pillars"|"dark"} Zone */

/**
 * Resetting the level gives it a new seed, but leaves the surroundings of everyone in it alone. So every choice that
 * those surroundings depend on is still made with the seed from before, and the new level grows on from there.
 * Newest reset first: the seed before it, and the areas it left alone, in blocks (far edges not included).
 * @typedef {{x0: number, z0: number, x1: number, z1: number}} Area
 * @type {{seed: number, areas: Area[]}[]}
 */
export const eras = [];
// What the coordinates given to rand() stand for: how many blocks one step is, by salt. Some salts have two uses.
const STEPS = { 2: [35], 26: [35, 14], 14: [70], 33: [105], 10: [12], 12: [28], 32: [19], 21: [8], 22: [8], 23: [1, 2], 24: [1], 25: [14], 29: [35], 35: [7, 2], 36: [1], 37: [1] };
const stepsOf = Array.from({ length: 100 }, (_, salt) => STEPS[salt] ?? (salt >= 40 ? [35] : [7])); // the rest: zones, or cells

/** Does anything in these areas depend on this choice? Generous. */
function matters(areas, a, b, salt) {
  if (salt === 1) return areas.some((r) => (b ? a * 7 < r.z1 + 45 && a * 7 > r.z0 - 45 : a * 7 < r.x1 + 45 && a * 7 > r.x0 - 45)); // a wall line, all the way along
  if (salt === 29) [a, b] = [a >> 6, b >> 6]; // one pit out of a zone's 64 x 64
  for (const step of stepsOf[salt % 100]) {
    const across = salt === 20 ? 0.25 : step; // four rows to a block
    const deep = salt === 20 ? 1 : step;
    const more = Math.min(30, Math.max(9, step) + 2);
    for (const r of areas) if (a * across < r.x1 + more && (a + 1) * across > r.x0 - more && b * deep < r.z1 + more && (b + 1) * deep > r.z0 - more) return true;
  }
  return false;
}

/**
 * Starts the level again with another seed, everywhere except in these areas.
 * @param {number} seed the one in use until now @param {Area[]} areas
 */
export function startOver(seed, areas) {
  for (const cell of turns.keys()) {
    const [i, j] = cell.split(",").map(Number);
    if (!matters(areas, i, j, 3)) turns.delete(cell);
  }
  const holds = (q, r) => q.x0 <= r.x0 && q.z0 <= r.z0 && q.x1 >= r.x1 && q.z1 >= r.z1;
  // Reset again on the same spot: nothing of the level in between is left.
  if (eras.length && areas.every((r) => eras[0].areas.some((q) => holds(q, r)))) eras[0] = { seed: eras[0].seed, areas };
  else eras.unshift({ seed, areas });
  // Forget resets that have nothing to do with these areas. Wall lines run on forever, so level with them counts too.
  const near = (q, r) => (q.x0 < r.x1 + 200 && q.x1 > r.x0 - 200) || (q.z0 < r.z1 + 200 && q.z1 > r.z0 - 200);
  const last = eras.findIndex((era, n) => (n ? !era.areas.some((q) => areas.some((r) => near(q, r))) : !areas.length));
  if (last >= 0) eras.length = last;
  if (eras.length > 24) eras.length = 24;
}

/** @param {number} seed @param {number} a @param {number} b @param {number} salt */
export function rand(seed, a, b, salt) {
  for (const era of eras) {
    if (!matters(era.areas, a, b, salt)) break;
    seed = era.seed;
  }
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(salt, 2147483647) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Smooth noise, 0-1: blobs roughly `size` across. */
function noise(seed, x, z, size, salt) {
  const gx = Math.floor(x / size);
  const gz = Math.floor(z / size);
  const ease = (t) => t * t * (3 - 2 * t);
  const u = ease(x / size - gx);
  const v = ease(z / size - gz);
  const n = (a, b) => rand(seed, gx + a, gz + b, salt);
  const top = n(0, 0) * (1 - u) + n(1, 0) * u;
  const bottom = n(0, 1) * (1 - u) + n(1, 1) * u;
  return top * (1 - v) + bottom * v;
}

// Wall lines are nudged by 0-2 blocks so rooms vary in size.
const line = (seed, i, axis) => i * PITCH + Math.floor(rand(seed, i, axis, 1) * 3);

function locate(seed, v, axis) {
  let i = Math.floor(v / PITCH);
  if (v < line(seed, i, axis)) i--;
  const start = line(seed, i, axis);
  return { i, start, end: line(seed, i + 1, axis) };
}

/**
 * Peripheral Shift: how many times each cell has rearranged itself, by "i,j". This is the one
 * thing besides the seed that the layout depends on.
 * @type {Map<string, number>}
 */
export const turns = new Map();
const turn = (i, j, salt) => (turns.size ? salt + 100 * (turns.get(`${i},${j}`) ?? 0) : salt);

/**
 * halls: tight maze / rooms: offices / open: one enormous room with nothing holding the ceiling up / holes: a long room with pits in it /
 * pillars: halls of thick columns, twice as wide as other zones / dark: blackout maze /
 * manila: an empty floor around the one room that is different
 * @returns {Zone}
 */
export function zoneOf(seed, i, j) {
  const a = Math.floor(i / ZONE);
  const b = Math.floor(j / ZONE);
  if (rand(seed, Math.floor(a / VAST), Math.floor(b / VAST), 33) < 0.13) return "open";
  if (rand(seed, a >> 1, b >> 1, 14) < 0.1) return "pillars";
  if (rand(seed, a, b, 26) < 0.01) return "manila";
  const r = rand(seed, a, b, 2);
  return r < 0.39 ? "halls" : r < 0.78 ? "rooms" : r < 0.87 ? "holes" : "dark";
}
const WALL_CHANCE = { halls: 0.85, rooms: 0.6, dark: 0.7, holes: 0.6 };

// Each cell owns its west (side 0) and north (side 1) edge. One of the two is always
// passable, so following it always leads out: no sealed rooms, ever, however often it shifts.
function edge(seed, i, j, side) {
  const zone = zoneOf(seed, i, j);
  if (zone === "pillars" || zone === "manila") return "gap";
  if (zone === "open") {
    // Nothing inside. Around the outside: walls, with a way through here and there.
    const [west, north] = [zoneOf(seed, i - 1, j) === "open", zoneOf(seed, i, j - 1) === "open"];
    if (side === 0 ? west : north) return "gap";
    const luck = rand(seed, i, j, 34 + side);
    return luck < 0.3 || (side === 1 && !west) ? "door" : luck < 0.4 ? "gap" : "wall";
  }
  if (zone === "holes") {
    const a = Math.floor(i / ZONE);
    const b = Math.floor(j / ZONE);
    const { turned, width, door } = holePlan(seed, a, b);
    const [u, v] = turned ? [j - b * ZONE, i - a * ZONE] : [i - a * ZONE, j - b * ZONE];
    const isLong = side === (turned ? 1 : 0); // is this one of the long walls?
    if (u < width) return isLong ? (u === 0 ? "wall" : "gap") : v === 0 && u !== door ? "wall" : "gap";
  }
  const guaranteed = rand(seed, i, j, turn(i, j, 3)) < 0.5 ? 0 : 1;
  if (side !== guaranteed && rand(seed, i, j, turn(i, j, 4)) < WALL_CHANCE[zone]) return "wall";
  // Now and then one stands alone, deep in the maze.
  if (zone === "halls" && rand(seed, i, j, 27 + side) < 0.04) return "arch";
  const doorway = zone === "rooms" || zone === "holes" ? 0.75 : 0.35;
  return rand(seed, i, j, turn(i, j, 5 + side)) < doorway ? "door" : "gap";
}

/**
 * The way out: a stretch of wall, two blocks wide, that is not really there. Rare, and it never shifts.
 * @returns {{side: number, x: number, z: number}[]} its blocks, if this cell has one
 */
export function exitIn(seed, i, j) {
  if (rand(seed, i, j, 38) >= 0.0017 || !["halls", "rooms"].includes(zoneOf(seed, i, j))) return [];
  const side = edge(seed, i, j, 0) === "wall" ? 0 : edge(seed, i, j, 1) === "wall" ? 1 : -1;
  if (side < 0) return [];
  const [x, z] = [line(seed, i, 0), line(seed, j, 1)];
  const middle = side ? (line(seed, i + 1, 0) - x) >> 1 : (line(seed, j + 1, 1) - z) >> 1;
  return [0, 1].map((n) => (side ? { side, x: x + middle + n, z } : { side, x, z: z + middle + n }));
}

/**
 * Something standing on the floor of this cell, clear of the walls: Almond Water, or what someone left behind.
 * There is more to find in the Blackout Zones.
 * @returns {{kind: "almond_bottle"|"crate", x: number, z: number} | undefined}
 */
export function thingIn(seed, i, j) {
  const luck = rand(seed, i, j, 39);
  if (luck > 0.008 && luck < 0.993) return undefined;
  const zone = zoneOf(seed, i, j);
  if (!["halls", "rooms", "open", "dark"].includes(zone) || (luck > 0.5 && luck < 0.9965 && zone !== "dark")) return undefined;
  const at = (n, axis, salt) => {
    const start = line(seed, n, axis);
    return start + 2 + Math.floor(rand(seed, i, j, salt) * (line(seed, n + 1, axis) - start - 3));
  };
  return { kind: luck < 0.5 ? "almond_bottle" : "crate", x: at(i, 0, 18), z: at(j, 1, 19) };
}

/**
 * One column of a wall line. jamb: the side a doorway or arch leans on.
 * @returns {{shape: "air"|"wall"|"lintel"|"arch", jamb?: Side, framed?: boolean, pale?: boolean, thin?: boolean}}
 */
function edgeColumn(seed, i, j, side, along, length) {
  const kind = edge(seed, i, j, side);
  if (kind === "gap") return { shape: "air" };
  if (kind === "wall") {
    const [x, z] = [line(seed, i, 0) + (side ? along : 0), line(seed, j, 1) + (side ? 0 : along)];
    return { shape: "wall", thin: exitIn(seed, i, j).some((at) => at.x === x && at.z === z) };
  }
  /** @type {[Side, Side]} */
  const jambs = side === 0 ? ["n", "s"] : ["w", "e"];
  if (kind === "arch") {
    // An arcade: two open, one post, repeated for as long as it fits.
    const step = (along - 1) % 3;
    if (step === 2 || along - step + 1 >= length) return { shape: "wall", pale: true };
    return { shape: "arch", jamb: jambs[step], pale: true };
  }
  const start = 1 + Math.floor(rand(seed, i, j, turn(i, j, 7 + side)) * (length - 2));
  if (along !== start && along !== start + 1) return { shape: "wall" };
  return { shape: "lintel", jamb: jambs[along - start], framed: rand(seed, i, j, turn(i, j, 15 + side)) < 0.5 };
}

/** The post where four wall lines meet. */
function corner(seed, i, j) {
  const around = [edge(seed, i, j, 0), edge(seed, i, j, 1), edge(seed, i - 1, j, 1), edge(seed, i, j - 1, 0)];
  const pale = around.includes("arch");
  return !["holes", "open", "manila"].includes(zoneOf(seed, i, j)) || around.some((kind) => kind !== "gap") ? { shape: "wall", pale } : { shape: "air" };
}

/**
 * Holes, after the photo on the wiki: an ordinary long room, entered through a wide gap at one
 * end, with a tidy block of pits in the floor. No two are quite the same. Cells beside the room
 * are offices. "across" and "along" are measured from the room's near corner.
 * @typedef {object} HolePlan
 * @property {boolean} turned runs west to east, rather than north to south
 * @property {number} width of the room, in cells @property {number} door which of those the gap is in
 * @property {number} size of a pit @property {number} pitch from one pit to the next
 * @property {number} cols @property {number} rows @property {number} across @property {number} along
 * @property {"full"|"corner"|"aisle"|"gaps"} shape
 */
/** @type {Map<string, HolePlan>} */
const plans = new Map();
/** @returns {HolePlan} */
function holePlan(seed, a, b) {
  const key = `${seed},${a},${b}`;
  let plan = plans.get(key);
  if (plan) return plan;
  const roll = (n) => rand(seed, a, b, 40 + n);
  const pick = (n, from, to) => from + Math.floor(roll(n) * (to - from + 1));
  const turned = roll(0) < 0.5;
  const width = roll(1) < 0.25 ? 2 : roll(1) < 0.75 ? 3 : 4;
  const [first, axis] = turned ? [b * ZONE, 1] : [a * ZONE, 0];
  const [start, other] = turned ? [a * ZONE, 0] : [b * ZONE, 1];
  // Usually two square and two apart, as in the photo. Some are wider, and some very close together.
  const size = width === 2 || roll(2) < 0.7 ? 2 : 3;
  const pitch = size + (roll(3) < 0.7 ? 2 : 1);
  // Two blocks stay clear along every wall, so there is always a way round.
  const wide = line(seed, first + width, axis) - line(seed, first, axis) - 5;
  const long = line(seed, start + ZONE, other) - line(seed, start, other) - 5;
  const most = (room) => Math.floor((room + pitch - size) / pitch);
  const cols = Math.min(most(wide), pick(4, 2, 6));
  const rows = Math.min(most(long), pick(5, 3, 8));
  const spare = (room, n) => room - (n * pitch - (pitch - size));
  plan = {
    turned, width, door: pick(6, 0, width - 1), size, pitch, cols, rows,
    across: 3 + Math.round((spare(wide, cols) * pick(7, 0, 2)) / 2), // against one side, the other, or central
    along: 3 + Math.floor(roll(8) * (Math.min(spare(long, rows), 6) + 1)),
    shape: cols * rows < 12 || roll(9) < 0.4 ? "full" // a small one with pieces missing is no grid
       : roll(9) < 0.68 ? "corner" : roll(9) < 0.84 ? "aisle" : "gaps",
  };
  if (plans.size > 400) plans.clear();
  plans.set(key, plan);
  return plan;
}

/** Is there a pit here? */
function holeAt(seed, x, z, i, j) {
  const a = Math.floor(i / ZONE);
  const b = Math.floor(j / ZONE);
  const plan = holePlan(seed, a, b);
  const dx = x - line(seed, a * ZONE, 0);
  const dz = z - line(seed, b * ZONE, 1);
  const across = (plan.turned ? dz : dx) - plan.across;
  const along = (plan.turned ? dx : dz) - plan.along;
  const col = Math.floor(across / plan.pitch);
  const row = Math.floor(along / plan.pitch);
  if (col < 0 || col >= plan.cols || row < 0 || row >= plan.rows) return false;
  if (across % plan.pitch >= plan.size || along % plan.pitch >= plan.size) return false;
  if (plan.shape === "corner") return !(col >= plan.cols / 2 && row >= plan.rows / 2);
  if (plan.shape === "aisle") return row !== plan.rows >> 1;
  return plan.shape !== "gaps" || rand(seed, a * 64 + col, b * 64 + row, 29) > 0.2;
}

/**
 * Somewhere to wake up after falling in at (x, z): on the floor of the same room, back to a
 * plain stretch of wall, a little way from the pits and looking towards them.
 * @param {number} luck 0 to 1: which of the good places to use
 * @returns {{x: number, z: number, yaw: number}} exact position, and direction in degrees
 */
export function wakeSpot(seed, x, z, luck) {
  const { i, j } = cellAt(seed, x, z);
  const a = Math.floor(i / ZONE);
  const b = Math.floor(j / ZONE);
  const { turned, width } = holePlan(seed, a, b);
  const x0 = line(seed, a * ZONE, 0);
  const z0 = line(seed, b * ZONE, 1);
  const x1 = line(seed, a * ZONE + (turned ? ZONE : width), 0);
  const z1 = line(seed, b * ZONE + (turned ? width : ZONE), 1);
  const pits = [];
  for (let px = x0 + 1; px < x1; px++) for (let pz = z0 + 1; pz < z1; pz++) if (holeAt(seed, px, pz, i, j)) pits.push([px, pz]);

  const found = [];
  /** @param {number} wx @param {number} wz step from the floor to the wall behind */
  const consider = (px, pz, wx, wz) => {
    for (let k = -1; k <= 1; k++) if (columnAt(seed, px + wx + k * wz, pz + wz + k * wx).shape !== "wall") return;
    if (columnAt(seed, px, pz).shape !== "air") return;
    let near = Infinity;
    let to = pits[0];
    for (const pit of pits) {
      const far = Math.hypot(pit[0] - px, pit[1] - pz);
      if (far < near) [near, to] = [far, pit];
    }
    // Look out from the wall, turned part of the way towards the nearest pit.
    const out = Math.atan2(wx, -wz);
    let turn = Math.atan2(-(to[0] - px), to[1] - pz) - out;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const yaw = ((out + Math.max(-0.7, Math.min(0.7, turn))) * 180) / Math.PI;
    found.push({ near, x: px + 0.5 + wx * 0.15, z: pz + 0.5 + wz * 0.15, yaw });
  };
  for (let px = x0 + 2; px < x1 - 1; px++) {
    consider(px, z0 + 1, 0, -1);
    consider(px, z1 - 1, 0, 1);
  }
  for (let pz = z0 + 2; pz < z1 - 1; pz++) {
    consider(x0 + 1, pz, -1, 0);
    consider(x1 - 1, pz, 1, 0);
  }
  // Best is far enough to be safe and close enough to see what you came out of.
  const good = found.filter(({ near }) => near >= 3.5 && near <= 8);
  const from = good.length ? good : found.sort((p, q) => q.near - p.near).slice(0, 4);
  const pick = from[Math.min(from.length - 1, Math.floor(luck * from.length))];
  if (pick) return { x: pick.x, z: pick.z, yaw: pick.yaw };
  const spot = safeSpot(seed, x, z);
  return { x: spot.x + 0.5, z: spot.z + 0.5, yaw: 0 };
}

/** Position within the Manila Room of a "manila" zone: 0 to 11 each way, outside it beyond that. */
function manilaAt(seed, x, z, i, j) {
  const at = (v, n, axis) => {
    const first = Math.floor(n / ZONE) * ZONE;
    return v - (((line(seed, first, axis) + line(seed, first + ZONE, axis)) >> 1) - ROOM / 2);
  };
  return { x: at(x, i, 0), z: at(z, j, 1) };
}
const within = (v, margin = 0) => v.x >= -margin && v.x < ROOM + margin && v.z >= -margin && v.z < ROOM + margin;

/** Where the radio stands, if (x, z) is on the floor around a Manila Room or in it. */
export function radioAt(seed, x, z) {
  const { i, j } = cellAt(seed, x, z);
  if (zoneOf(seed, i, j) !== "manila") return undefined;
  const at = manilaAt(seed, x, z, i, j);
  return { x: x - at.x + 2, z: z - at.z + 2 };
}

/** One column of the Manila Room: ornate paper inside and out, and a door in each wall. */
function manilaColumn({ x, z }) {
  const edgeOf = (v) => Math.min(v, ROOM - 1 - v); // 0 outer wall, 1 inner wall, 2+ floor
  const depth = Math.min(edgeOf(x), edgeOf(z));
  const northSouth = edgeOf(z) < 2 && x === (z < 6 ? 5 : 6);
  const eastWest = edgeOf(x) < 2 && z === (x < 6 ? 6 : 5);
  const door = northSouth || eastWest;
  /** @type {Side} */
  const jamb = northSouth ? "w" : "n";
  let item = "";
  if ((x === 5 || x === 6) && (z === 5 || z === 6)) item = `table|quarter=${z === 5 ? "n" : "s"}${x === 5 ? "w" : "e"}`;
  else if (x === 4 && z === 5) item = "chair|side=w";
  else if (x === 7 && z === 6) item = "chair|side=e";
  else if (x === 2 && z === 2) item = "radio";
  /** @type {"air"|"wall"} */
  const shape = depth < 2 && !door ? "wall" : "air";
  return { shape, jamb, manila: { depth, door, item, lamp: z === 5 && (x === 5 || x === 6) ? x - 5 : -1 } };
}

// The whole carpet is damp; this is how much wetter than usual it is here.
// Wide, slow noise and many small levels: no single step is big enough to see.
function wetness(seed, x, z) {
  const value = (noise(seed, x, z, 12, 10) - 0.5) / 0.42;
  return Math.round(Math.min(Math.max(value, 0), 1) * WET_LEVELS);
}

/**
 * How far under a Blackout Zone's carpet is: 0 dry, up to 1 the bottom of a pool. Nobody knows
 * what it is. Always 0 along the edge of the zone, so it never stops dead at a doorway.
 */
function flood(seed, x, z, i, j) {
  const inside = (v, n, axis) => {
    const first = Math.floor(n / ZONE) * ZONE;
    return Math.min(v - line(seed, first, axis), line(seed, first + ZONE, axis) - v);
  };
  const edge = Math.min(Math.max(Math.min(inside(x, i, 0), inside(z, j, 1)) / 13, 0), 1);
  return Math.min(Math.max((noise(seed, x, z, 19, 32) - 0.06) / 0.5, 0), 1) * edge * edge * (3 - 2 * edge);
}

/** How much stands on the carpet at the north-west corner of block (x, z): 0 nothing, 1 puddles, 2 all under. */
function poolAt(seed, x, z) {
  const { i, j } = cellAt(seed, x, z);
  if (zoneOf(seed, i, j) !== "dark") return 0;
  const deep = flood(seed, x, z, i, j) + (rand(seed, x, z, 36) - 0.5) * 0.18; // a ragged shore, not a round one
  return deep < 0.46 ? 0 : deep < 0.6 ? 1 : 2;
}

/** Even, so that a two-block light always fills half of a two-by-two ceiling tile. */
const middle = ({ start, end }) => (start + ((end - start) >> 1)) & ~1;

// Tubes were replaced a few rooms at a time, so neighbours usually match.
/** @returns {"warm"|"cool"|"green"} */
function tubeTint(seed, i, j) {
  const age = noise(seed, i, j, 4, 12) + (rand(seed, i, j, 13) - 0.5) * 0.15;
  return age > 0.68 ? "cool" : age < 0.3 ? "green" : "warm";
}

/**
 * @typedef {object} Column
 * @property {"air"|"wall"|"lintel"|"arch"} shape
 * @property {Side} [jamb] @property {boolean} [framed]
 * @property {boolean} pale
 * @property {boolean} [thin] part of a way out
 * @property {string} [thing] what stands on the floor here
 * @property {boolean} hole no floor here
 * @property {number} soak what stands on the carpet at its four corners, as nw + 3 ne + 9 sw + 27 se: 0 to POOLS
 * @property {number} depth of the fluid, 0 to DEPTHS
 * @property {{depth: number, door: boolean, item: string, lamp: number}} [manila] part of the Manila Room
 * @property {"none"|"on"|"off"} light @property {"off"|"warm"|"cool"|"green"} tint @property {number} half
 * @property {number} wet
 */
/** @returns {Column} */
export function columnAt(seed, x, z) {
  const cx = locate(seed, x, 0);
  const cz = locate(seed, z, 1);
  const { i } = cx;
  const j = cz.i;
  const dx = x - cx.start;
  const dz = z - cz.start;
  const wide = cx.end - cx.start;
  const long = cz.end - cz.start;
  const zone = zoneOf(seed, i, j);
  let wet = wetness(seed, x, z);
  let soak = 0;
  let depth = 0;
  if (zone === "dark") {
    // Damp, then puddles, then under. Blocks share their corners, so whatever is on one runs on into the next.
    const deep = flood(seed, x, z, i, j);
    wet = Math.max(wet, Math.min(WET_LEVELS, Math.round((deep / 0.27) * WET_LEVELS)));
    if (deep > 0.1) soak = poolAt(seed, x, z) + 3 * poolAt(seed, x + 1, z) + 9 * poolAt(seed, x, z + 1) + 27 * poolAt(seed, x + 1, z + 1);
    if (soak) wet = WET_LEVELS;
    if (soak === POOLS) depth = deep < 0.72 ? 1 : deep < 0.82 ? 2 : DEPTHS;
  }
  const room = zone === "manila" ? manilaAt(seed, x, z, i, j) : null;
  if (room && within(room)) {
    const part = manilaColumn(room);
    const lit = part.manila.lamp >= 0;
    return { ...part, pale: false, hole: false, soak: 0, depth: 0, light: lit ? "on" : "none", tint: lit ? "warm" : "off", half: part.manila.lamp, wet };
  }

  /** @type {ReturnType<typeof edgeColumn>} */
  let part = { shape: "air" };
  if (room && within(room, 3)) part = { shape: "air" }; // keep all four doors clear
  else if (zone === "pillars" && edge(seed, i, j, 0) === "gap" && edge(seed, i, j, 1) === "gap") {
    // In a perfect grid, until they have shifted behind someone. Then some have moved, or gone.
    const moved = turns.get(`${i},${j}`) ? Math.floor(rand(seed, i, j, turn(i, j, 30)) * 5) : 0;
    const [px, pz] = [[0, 0], [1, 0], [2, 0], [0, 1], [9, 9]][moved];
    part = { shape: dx >= px && dx < px + 2 && dz >= pz && dz < pz + (moved === 3 ? 1 : 2) ? "wall" : "air" };
  } else if (dx === 0 && dz === 0) part = /** @type {any} */ (corner(seed, i, j));
  else if (dx === 0) part = edgeColumn(seed, i, j, 0, dz, long);
  else if (dz === 0) part = edgeColumn(seed, i, j, 1, dx, wide);
  else if (zone === "pillars" && dx < 2 && dz < 2) part = { shape: "wall" };

  /** @type {Column["light"]} */
  let light = "none";
  /** @type {Column["tint"]} */
  let tint = "off";
  const mid = middle(cx) - cx.start;
  const clash = room && within({ x: room.x + mid - dx, z: room.z }, 1);
  if (dz === long >> 1 && (dx === mid || dx === mid + 1) && !clash) {
    const dead = zone === "dark" || rand(seed, i, j, 9) < 0.12;
    if (!dead) tint = tubeTint(seed, i, j);
    light = tint === "off" ? "off" : "on";
  }
  const open = part.shape === "air";
  const found = open && !depth ? thingIn(seed, i, j) : undefined;
  return {
    ...part,
    pale: part.pale ?? false,
    hole: open && zone === "holes" && holeAt(seed, x, z, i, j),
    soak,
    depth,
    thing: found && found.x === x && found.z === z ? found.kind : "",
    light, tint, half: dx - mid, wet,
  };
}

/** Which cell contains (x, z). */
export function cellAt(seed, x, z) {
  return { i: locate(seed, x, 0).i, j: locate(seed, z, 1).i };
}

/** The cell containing (x, z), and the block in the middle of it. */
export function cellCentre(seed, x, z) {
  const cx = locate(seed, x, 0);
  const cz = locate(seed, z, 1);
  return {
    x: middle(cx),
    z: cz.start + ((cz.end - cz.start) >> 1),
    zone: zoneOf(seed, cx.i, cz.i),
  };
}

/** Which mood belongs at (x, z): the zone, except that only the Manila Room itself feels like it. */
export function areaAt(seed, x, z) {
  const { zone } = cellCentre(seed, x, z);
  return zone === "manila" && !columnAt(seed, x, z).manila ? "open" : zone;
}

/** The nearest place to the middle of a cell where someone can stand. */
export function safeSpot(seed, x, z) {
  const centre = cellCentre(seed, x, z);
  for (let reach = 0; reach < 16; reach++) {
    for (let a = -reach; a <= reach; a++) {
      for (let b = -reach; b <= reach; b++) {
        if (Math.max(Math.abs(a), Math.abs(b)) !== reach) continue;
        const { shape, hole, manila } = columnAt(seed, centre.x + a, centre.z + b);
        if (shape === "air" && !hole && !manila) return { x: centre.x + a, z: centre.z + b };
      }
    }
  }
  return { x: centre.x, z: centre.z };
}

const VIEWS = [[0, 1, 0], [1, 0, -90], [0, -1, 180], [-1, 0, 90]]; // step x, step z, yaw
/** Good places to see an area from in one zone: where to stand and which way to face. */
function viewsIn(seed, area, a, b) {
  const zone = area === "blackout" ? "dark" : area;
  // The enormous room is best seen from the middle of it.
  const centre = (n) => (area === "open" ? Math.floor(n / VAST) * VAST + (VAST >> 1) : n) * ZONE;
  const ci = centre(a);
  const cj = centre(b) + 2;
  const here = zoneOf(seed, ci, cj);
  const z = cellCentre(seed, 0, line(seed, cj, 1)).z;
  if (["exit", "almond_water", "crate"].includes(area)) {
    const spots = [];
    for (let i = a * ZONE; i < (a + 1) * ZONE; i++) {
      for (let j = b * ZONE; j < (b + 1) * ZONE; j++) {
        const [wall] = area === "exit" ? exitIn(seed, i, j) : [];
        if (wall) spots.push(wall.side ? { x: wall.x, z: wall.z + 3, yaw: 180 } : { x: wall.x + 3, z: wall.z, yaw: 90 });
        const thing = area === "exit" ? undefined : thingIn(seed, i, j);
        if (!thing || (thing.kind === "crate") !== (area === "crate") || !columnAt(seed, thing.x, thing.z).thing) continue;
        // Beside it, on whichever side there is most room.
        const west = thing.x - line(seed, i, 0) > line(seed, i + 1, 0) - thing.x;
        spots.push({ x: thing.x + (west ? -1 : 1), z: thing.z, yaw: west ? -90 : 90 });
      }
    }
    return spots;
  }
  if (area === "arches") {
    const arches = [];
    for (let n = 0; n < ZONE * ZONE * 2; n++) {
      const i = ci + ((n >> 1) % ZONE);
      const j = b * ZONE + Math.floor((n >> 1) / ZONE);
      if (edge(seed, i, j, n % 2) !== "arch") continue;
      const [si, sj] = n % 2 ? [i, j - 1] : [i - 1, j]; // stand in the cell before it
      if (zoneOf(seed, si, sj) === "dark") continue; // too dark to see from
      arches.push({ ...safeSpot(seed, line(seed, si, 0), line(seed, sj, 1)), yaw: n % 2 ? 0 : -90 });
    }
    return arches;
  }
  if (here !== zone) return [];
  if (area === "holes") {
    // Outside the gap, looking in: as far back as there is a clear view.
    const { turned, door } = holePlan(seed, a, b);
    const near = turned ? line(seed, ci, 0) : line(seed, b * ZONE, 1);
    const middle = turned ? cellCentre(seed, near, line(seed, b * ZONE + door, 1)).z : cellCentre(seed, line(seed, ci + door, 0), near).x;
    const at = (d) => (turned ? { x: near + d, z: middle } : { x: middle, z: near + d });
    let back = 1;
    while (back > -5) {
      const { shape, hole, manila } = columnAt(seed, at(back - 1).x, at(back - 1).z);
      const dark = areaAt(seed, at(back - 1).x, at(back - 1).z) === "dark"; // too dark to see from
      if (shape !== "air" || hole || manila || dark) break;
      back--;
    }
    return [{ ...at(back), yaw: turned ? -90 : 0 }];
  }
  const x = line(seed, ci + 2, 0);
  if (area === "manila") {
    const room = manilaAt(seed, x, z, ci, cj);
    return [{ x: x - room.x + 6, z: z - room.z + ROOM + 2, yaw: 180 }]; // outside the south door
  }
  const spot = safeSpot(seed, x, z);
  let best = { far: -1, yaw: 0 };
  for (const [sx, sz, yaw] of VIEWS) {
    let far = 0;
    while (far < 40 && columnAt(seed, spot.x + sx * (far + 1), spot.z + sz * (far + 1)).shape !== "wall") far++;
    if (far > best.far) best = { far, yaw };
  }
  return [{ ...spot, yaw: best.yaw }];
}

/**
 * The closest good place to see an area from.
 * @param {string} area one of AREAS
 * @param {(spot: {x: number, z: number}) => boolean} [accept] which places will do
 * @returns {{x: number, z: number, yaw: number} | undefined}
 */
export function findArea(seed, area, x, z, accept = () => true) {
  const { i, j } = cellAt(seed, x, z);
  const a0 = Math.floor(i / ZONE);
  const b0 = Math.floor(j / ZONE);
  const size = line(seed, ZONE, 0) - line(seed, 0, 0);
  let best;
  let least = Infinity;
  // Zones in rings around you. A place can lie outside its own zone, so look a little past the first find.
  for (let reach = 0; reach < 120 && (reach - 3) * size < least; reach++) {
    for (let a = a0 - reach; a <= a0 + reach; a++) {
      const side = Math.abs(a - a0) === reach;
      for (let b = b0 - reach; b <= b0 + reach; b += side ? 1 : 2 * reach) {
        for (const spot of viewsIn(seed, area, a, b)) {
          const far = Math.hypot(spot.x - x, spot.z - z);
          if (far < least && accept(spot)) [best, least] = [spot, far];
        }
      }
    }
  }
  return best;
}

/**
 * A fixture is two blocks. Half 0 is the light source; half 1 only glows. Dead tubes are
 * panels on both halves, so nothing that is off is ever a light source.
 * @param {{light: string, tint: string, half: number}} column @returns {string}
 */
export function lampKey({ light, tint, half }) {
  if (light === "none") return "";
  if (light === "off" || half === 1) return `light_panel|tint=${tint},half=${half}`;
  return tint === "warm" ? "light" : `light_${tint}`;
}

/**
 * Skirting needed in the air block at (x, z), as a key like "skirting|n=true,nw=true,ne=true".
 * Empty if it touches no wall. A corner is filled beside any wall and also when only
 * the diagonal block is one, which is what carries the board around outside corners.
 * @param {(x: number, z: number) => boolean} solid
 */
export function skirtingAt(solid, x, z) {
  if (solid(x, z)) return "";
  const n = solid(x, z - 1);
  const e = solid(x + 1, z);
  const s = solid(x, z + 1);
  const w = solid(x - 1, z);
  const parts = Object.entries({
    n, e, s, w,
    nw: n || w || solid(x - 1, z - 1),
    ne: n || e || solid(x + 1, z - 1),
    se: s || e || solid(x + 1, z + 1),
    sw: s || w || solid(x - 1, z + 1),
  }).filter(([, on]) => on).map(([part]) => `${part}=true`);
  return parts.length ? `skirting|${parts}` : "";
}

/**
 * Marks are meant to be noticed: "why is there a stain on this wall?" So each size x size patch
 * has just one column that may carry one, and it usually lands where nothing can be marked.
 */
function marked(seed, x, z, size, salt) {
  const a = Math.floor(x / size);
  const b = Math.floor(z / size);
  return x - a * size === Math.floor(rand(seed, a, b, salt) * size) && z - b * size === Math.floor(rand(seed, a, b, salt + 1) * size);
}

/**
 * Wear on one wall block. row 0 is just above the floor, row 3 just below the ceiling.
 * @param {Column} column
 */
function wallKey(seed, x, z, row, column) {
  const { shape, pale } = column;
  if (column.thin) return `thin_wall|low=${row === 0}`;
  const luck = rand(seed, x * 4 + row, z, 20); // a, b and c are all clean, just not identical
  const mark = marked(seed, x, z, 8, 21) ? rand(seed, x, z, 23) : 1;
  if (pale) return `wall_pale|wear=${row === 0 ? "base" : row === 3 && mark < 0.7 ? "stain" : luck < 0.35 ? "b" : "a"}`;
  if (row === 0) return `wall_base|wear=${luck < 0.1 ? "b" : "a"}`;
  // One long run down three blocks (full walls only), or a short drip, or something smaller.
  if (mark < 0.35 && shape === "wall") return `wall|wear=stain${4 - row}`;
  if (mark < 0.7 && row === 3) return "wall|wear=stain0";
  if (mark >= 0.7 && mark < 0.8 && row === 2) return "wall|wear=ghost";
  if (mark >= 0.8 && mark < 0.87 && row === 2) return "wall|wear=crack";
  if (mark >= 0.87 && mark < 0.94 && row === 1) return "wall|wear=scuff";
  if (mark >= 0.94 && mark < 1 && row === 2) return "wall|wear=bubble";
  return `wall|wear=${luck < 0.16 ? "b" : luck < 0.32 ? "c" : "a"}`;
}

/** One block of a ceiling tile. Tiles are two blocks square; `part` says which quarter this is. */
function tileKey(seed, x, z) {
  const part = (x & 1) + 2 * (z & 1);
  const [a, b] = [x >> 1, z >> 1];
  const luck = rand(seed, a, b, 23);
  const key = (tile) => `ceiling|tile=${tile},part=${part}`;
  // Whole tiles, and only over open floor, so nothing shows a wall top or a light through the gap.
  if (luck > 0.9965 && [0, 1, 2, 3].every((n) => {
    const { shape, light, manila } = columnAt(seed, a * 2 + (n & 1), b * 2 + (n >> 1));
    return shape === "air" && light === "none" && !manila;
  })) return key(luck > 0.998 ? "missing" : "vent");
  if (marked(seed, a, b, 7, 25) && part === Math.floor(rand(seed, a, b, 35) * 4)) return key(luck < 0.45 ? "stain1" : luck < 0.85 ? "stain2" : "crack");
  return key("abcd"[Math.floor(rand(seed, x, z, 23) * 4)]); // all clean: just never the same specks twice running
}

/** Merge matching columns of a 16x16 chunk into as few rectangles as possible. */
function rectangles(test) {
  const used = new Uint8Array(256);
  const out = [];
  const free = (x, z) => !used[z * 16 + x] && test(z * 16 + x);
  for (let z = 0; z < 16; z++) {
    for (let x = 0; x < 16; x++) {
      if (!free(x, z)) continue;
      let w = 1;
      while (x + w < 16 && free(x + w, z)) w++;
      let d = 1;
      grow: while (z + d < 16) {
        for (let k = 0; k < w; k++) if (!free(x + k, z + d)) break grow;
        d++;
      }
      for (let a = 0; a < d; a++) for (let b = 0; b < w; b++) used[(z + a) * 16 + x + b] = 1;
      out.push([x, z, x + w - 1, z + d - 1]);
    }
  }
  return out;
}

/** @typedef {[number, number, number, number, number, number, string]} Box x0,y0,z0, x1,y1,z1, key */

/**
 * Every block from the carpet to the ceiling over a w x d area: one list of keys per level,
 * ordered by z then x. "" is empty space.
 * @returns {{columns: Column[], levels: Map<number, string[]>}}
 */
function levelsOf(seed, ox, oz, w, d) {
  /** @type {Column[]} */
  const columns = [];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) columns.push(columnAt(seed, ox + x, oz + z));
  const each = (pick) => columns.map((column, n) => pick(column, ox + (n % w), oz + Math.floor(n / w), n));
  // Skirting looks one block past the edge, so boards line up between chunks.
  const solid = (x, z) => {
    const inside = x >= ox && x < ox + w && z >= oz && z < oz + d;
    return (inside ? columns[(z - oz) * w + x - ox] : columnAt(seed, x, z)).shape === "wall";
  };
  const skirts = each((c, x, z) => (c.shape === "wall" ? "" : skirtingAt(solid, x, z)));
  /** @type {Map<number, string[]>} */
  const levels = new Map();

  levels.set(FLOOR, each((c, x, z) => {
    if (c.hole) return "air";
    if (c.manila) return "boards";
    if (c.depth) return `fluid|depth=${c.depth}`;
    if (c.soak) return `carpet_soaked|nw=${c.soak % 3},ne=${Math.floor(c.soak / 3) % 3},sw=${Math.floor(c.soak / 9) % 3},se=${Math.floor(c.soak / 27)},cut=${rand(seed, x, z, 37) < 0.5 ? 0 : 1}`;
    return c.wet ? `carpet_damp|wet=${c.wet}` : "carpet";
  }));
  const tiles = each((c, x, z) => {
    if (c.shape === "wall") return "ceiling_edge";
    return lampKey(c) || (c.manila ? "wall_pale|wear=a" : tileKey(seed, x, z));
  });
  levels.set(CEILING, tiles);

  levels.set(FLOOR + 1, each((c, x, z, n) => {
    if (c.manila) return manilaKey(c, 0) || skirts[n].replace("skirting|", "moulding|");
    if (c.shape === "wall") return wallKey(seed, x, z, 0, c);
    if (c.framed) return `door_frame|side=${c.jamb},top=false`;
    if (c.thing) return c.thing;
    const skirt = skirts[n];
    const luck = rand(seed, x, z, 24);
    if (skirt) {
      const side = /[|,]([nesw])=/.exec(skirt)?.[1];
      return side && c.shape === "air" && (x + z) % 2 === 0 && luck < 0.05 ? `${skirt},socket=${side}` : skirt;
    }
    return tiles[n].startsWith("ceiling|tile=missing") && luck < 0.35 && !c.hole && !c.depth ? "debris" : "";
  }));
  for (let row = 1; row <= 3; row++) {
    levels.set(FLOOR + 1 + row, each((c, x, z) => {
      if (c.manila) {
        // Under the ceiling, a moulding all the way round. It runs on over the doors.
        const crown = row === 3 && c.manila.depth >= 2 ? skirtingAt((a, b) => (columnAt(seed, a, b).manila?.depth ?? 0) < 2, x, z) : "";
        return crown.replace("skirting|", "moulding|top=true,") || manilaKey(c, row);
      }
      if (c.shape === "wall") return wallKey(seed, x, z, row, c);
      // The top of an arch is a block below the ceiling, with wall above it.
      if (c.shape === "arch") return row === 3 ? wallKey(seed, x, z, row, c) : row === 2 ? `arch|side=${c.jamb}` : "";
      if (c.shape !== "lintel") return "";
      return row === 3 ? wallKey(seed, x, z, row, c) : c.framed ? `door_frame|side=${c.jamb},top=${row === 2}` : "";
    }));
  }
  return { columns, levels };
}

/** @param {Column} column */
function manilaKey({ shape, jamb, manila }, row) {
  if (shape === "wall") return "manila_wall";
  if (!manila?.door) return row === 0 ? (manila?.item ?? "") : "";
  if (row >= 2) return "manila_wall";
  return manila.depth === 0 ? `door|side=${jamb},top=${row === 1}` : `door_frame|side=${jamb},top=${row === 1},wood=true`;
}

/** What belongs at one place between floor and ceiling, as things are now. */
export function keyAt(seed, x, y, z) {
  return levelsOf(seed, x, z, 1, 1).levels.get(y)?.[0] || "air";
}

/** Everything needed to build one chunk, in order. @returns {Box[]} */
export function chunkBoxes(seed, chunkX, chunkZ) {
  const ox = chunkX * 16;
  const oz = chunkZ * 16;
  const { columns, levels } = levelsOf(seed, ox, oz, 16, 16);
  /** @type {Box[]} */
  const boxes = [];
  const whole = (y0, y1, key) => boxes.push([ox, y0, oz, ox + 15, y1, oz + 15, key]);
  /** Lay one level of keys, one per column. `base` is filled first, whole, where that saves work. */
  const lay = (y, keys, base = "", y0 = y) => {
    if (base) whole(y, y, base);
    for (const key of new Set(keys)) {
      if (!key || key === base) continue;
      for (const [x0, z0, x1, z1] of rectangles((n) => keys[n] === key)) boxes.push([ox + x0, y0, oz + z0, ox + x1, y, oz + z1, key]);
    }
  };
  // Holes go first: solid dark, then dug out, so the way down is never open to the void.
  const pits = columns.map((c) => (c.hole ? "air" : ""));
  // A pit beside the edge of the next chunk needs that side of its shaft from us.
  let dug = pits.includes("air");
  for (let n = 0; n < 16 && !dug; n++) {
    dug = [[-1, n], [16, n], [n, -1], [n, 16]].some(([x, z]) => columnAt(seed, ox + x, oz + z).hole);
  }
  whole(dug ? FLOOR - PIT_DEPTH : FLOOR - 1, FLOOR - 1, "plenum");
  if (pits.includes("air")) lay(FLOOR - 1, pits, "", FLOOR - PIT_DEPTH + 1);
  lay(FLOOR, levels.get(FLOOR), "carpet");
  lay(CEILING, levels.get(CEILING), "ceiling|tile=a,part=0");
  whole(CEILING + 1, CEILING + 1, "plenum");
  for (let y = FLOOR + 1; y < CEILING; y++) lay(y, levels.get(y));
  // The marker goes last: its presence is how we know a chunk is finished.
  boxes.push([ox, CEILING + 2, oz, ox, CEILING + 2, oz, MARKER]);
  return boxes;
}

/** Can this cell rearrange itself? Arches are the stable part of the level; holes and the Manila Room stay too. */
export function canShift(seed, i, j) {
  return ["halls", "rooms", "dark", "pillars"].includes(zoneOf(seed, i, j))
    && !exitIn(seed, i, j).length && edge(seed, i, j, 0) !== "arch" && edge(seed, i, j, 1) !== "arch";
}

/**
 * Rearranges the cell containing (x, z) and says which blocks that changes. Everything stays reachable.
 * @returns {{x: number, y: number, z: number, key: string}[]}
 */
export function shiftCell(seed, x, z) {
  const cx = locate(seed, x, 0);
  const cz = locate(seed, z, 1);
  const cell = `${cx.i},${cz.i}`;
  const ox = cx.start - 1;
  const oz = cz.start - 1;
  const w = cx.end - cx.start + 3;
  const d = cz.end - cz.start + 3;
  const before = levelsOf(seed, ox, oz, w, d).levels;
  turns.set(cell, (turns.get(cell) ?? 0) + 1);
  const changes = [];
  for (const [y, keys] of levelsOf(seed, ox, oz, w, d).levels) {
    const old = before.get(y);
    keys.forEach((key, n) => {
      if (old && key !== old[n]) changes.push({ x: ox + (n % w), y, z: oz + Math.floor(n / w), key: key || "air" });
    });
  }
  return changes;
}
