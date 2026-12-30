// What a flashlight looks like: a soft cone in the air, a spot where it lands, and a glare when it points at you.
// They are particles, sent to each player on their own, so nothing is ever left behind in the world. A new one comes every
// tick, and each fades in and out over the next few, so that something drawn twenty times a second still moves smoothly.
import { MolangVariableMap } from "@minecraft/server";
import { isShining } from "./flashlight.js";
import { keepWalls, lightWalls, plain } from "./walls.js";

const REACH = 18; // blocks
const SPREAD = 0.21; // half its width, for each block of length
const SEEN_FROM = 48;
const LIFE = 0.2; // seconds that a particle lasts
const OWN_LIFE = 0.15; // for your own beam: less smooth, but it keeps up better with where you look
const LAYERS = 1; // of brightening on top of each other: with those of the ticks before, each makes things about four times brighter
const NORMALS = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], East: [1, 0, 0], West: [-1, 0, 0] };

/** @param {number[]} v */
const vector = (v) => ({ x: v[0], y: v[1], z: v[2] });
const along = (p, d, t) => ({ x: p.x + d.x * t, y: p.y + d.y * t, z: p.z + d.z * t });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
function towards(from, to) {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const length = Math.max(Math.hypot(d.x, d.y, d.z), 1e-4);
  return { length, way: { x: d.x / length, y: d.y / length, z: d.z / length } };
}

/**
 * Where a ray meets the first solid thing in its way. The game says which side of the block that is, and where on it, but how
 * deep it says that side lies is wrong for some sides: a whole block off. So the depth comes from the side itself, and what
 * the game says about it only counts for things thinner than a block, if it fits with the rest.
 */
function meet(dimension, from, way, maxDistance) {
  // Whole blocks only: a ray of half a block seems to hit nothing, ever. What is too far away is left out below.
  const hit = dimension.getBlockFromRay(from, way, { maxDistance: Math.ceil(maxDistance), includePassableBlocks: false, includeLiquidBlocks: false });
  if (!hit) return undefined;
  const normal = vector(NORMALS[hit.face]);
  const axis = normal.x ? "x" : normal.y ? "y" : "z";
  if (Math.abs(way[axis]) < 1e-6) return undefined;
  const side = normal[axis] > 0 ? 1 : 0;
  const said = hit.faceLocation[axis];
  const inside = said > 0.01 && said < 0.99;
  let best;
  for (const depth of inside ? [said, 1 - said, side] : [side]) {
    const distance = (hit.block.location[axis] + depth - from[axis]) / way[axis];
    if (distance < -0.01 || distance > maxDistance + 0.01) continue;
    const at = along(from, way, distance);
    let error = 0;
    for (const other of ["x", "y", "z"]) if (other !== axis) error += Math.abs(at[other] - hit.block.location[other] - hit.faceLocation[other]);
    if (!best || error < best.error - 0.01) best = { at, normal, error };
  }
  return best;
}

/** Where the light leaves the lamp, which way it goes, and where it lands. */
function cast(dimension, eyes, view) {
  const flat = Math.hypot(view.x, view.z) || 1; // held a little to the right, and lower than the eyes
  const lamp = { x: eyes.x + view.x * 0.4 - (view.z / flat) * 0.3, y: eyes.y + view.y * 0.4 - 0.4, z: eyes.z + view.z * 0.4 + (view.x / flat) * 0.3 };
  const hit = meet(dimension, eyes, view, REACH);
  const end = hit?.at ?? along(eyes, view, REACH);
  const beam = towards(lamp, end);
  const wide = 0.1 + beam.length * SPREAD;
  return { lamp, end, ...beam, wide, spots: hit ? land(dimension, end, hit.normal, wide) : [] };
}

/**
 * The spot, folded around the corners it reaches: where a wall meets the floor, the rest of the circle lies on the floor.
 * That is the same circle again, as far behind the wall as the corner is away, so the two halves meet exactly.
 */
function land(dimension, end, n, wide) {
  const spots = [{ at: along(end, n, 0.03), normal: n, away: 0 }];
  for (const side of Object.values(NORMALS)) {
    const t = vector(side);
    if (dot(t, n)) continue;
    const from = along(end, n, 0.25); // clear of the skirting
    const hit = meet(dimension, from, t, wide);
    if (!hit || dot(hit.normal, t) !== -1) continue;
    const away = Math.abs(dot(hit.at, t) - dot(end, t));
    spots.push({ at: along(along(along(end, t, away), n, -away), hit.normal, 0.03), normal: hit.normal, away, corner: n });
  }
  return spots.sort((a, b) => a.away - b.away); // the closest first
}

/** Whether there is anything here to shine on: right behind the surface, or a little deeper, for the wall behind a skirting. */
function solid(dimension, at, n) {
  return [-0.1, -0.5].some((depth) => {
    const { x, y, z } = along(at, n, depth);
    try {
      const block = dimension.getBlock({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
      return !block || block.typeId !== "minecraft:air";
    } catch {
      return true; // not loaded, or outside the world: nothing to be seen there either way
    }
  });
}

/**
 * Where the wall that the beam points at ends, such as at a doorway: the light must not hang in the air there, in front of
 * whatever is behind. Looks at each block it reaches, in all four directions, and cuts it off at the closest end.
 */
function trim(dimension, { end, wide, spots }) {
  const spot = spots.find((s) => !s.corner);
  if (!spot) return;
  const n = spot.normal;
  let closest = wide;
  for (const side of Object.values(NORMALS)) {
    const t = vector(side);
    if (dot(t, n)) continue;
    const fold = spots.find((s) => s.corner && dot(s.normal, t) === -1);
    const until = Math.min(closest, fold ? fold.away - 0.1 : wide);
    const here = dot(end, t); // how far along: the next block starts at the next whole number
    for (let edge = Math.floor(here + 0.001) + 1 - here; edge < until; edge++) {
      if (solid(dimension, along(end, t, edge + 0.1), n)) continue;
      closest = edge;
      spot.corner = { x: -t.x, y: -t.y, z: -t.z };
      spot.away = -edge;
      break;
    }
  }
}

function send(viewer, effect, location, values) {
  const variables = new MolangVariableMap();
  for (const name in values) variables.setFloat(`variable.${name}`, values[name]);
  viewer.spawnParticle(effect, location, variables);
}

/** @param {boolean} [own] whether they are the one holding it */
function show(viewer, beam, own = false) {
  const life = own ? OWN_LIFE : LIFE;
  const strength = LIFE / life; // the shorter they last, the fewer there are at once
  const { lamp, spots, wide, length, way } = beam;
  const eyes = viewer.getHeadLocation();
  const { length: distance, way: look } = towards(lamp, eyes);
  if (distance > SEEN_FROM) return;
  const facing = dot(way, look); // 1 when it shines straight at them
  const air = own ? 0.7 : Math.min(1, (1 - Math.abs(facing)) * 6); // seen from the end, a flat cone is only a line
  if (length > 0.6 && air > 0.02) {
    send(viewer, own ? "backrooms:beam_own" : "backrooms:beam", along(lamp, way, length / 2), { dx: way.x, dy: way.y, dz: way.z, len: length / 2, wide: length * SPREAD, light: air * strength, life });
  }
  for (const { at, normal } of spots) {
    // The first adds nothing: it multiplies what is behind it. With Vibrant Visuals it would be solid black: walls.js does it there.
    // There, the wall itself is lit, and a glow on top would be multiplied as well.
    if (!plain(viewer)) break;
    send(viewer, "backrooms:beam_light", at, { dx: normal.x, dy: normal.y, dz: normal.z, wide, layers: LAYERS, light: 1, life });
    send(viewer, "backrooms:beam_spot", at, { dx: normal.x, dy: normal.y, dz: normal.z, wide, light: 0.3 * (1 - (0.6 * length) / REACH) * strength, life });
  }
  if (facing > 0 && !own) {
    const glare = Math.max(0, (facing - 0.7) / 0.3) ** 2;
    send(viewer, "backrooms:beam_glare", lamp, { wide: 0.12 + glare * (0.5 + distance * 0.05), light: 0.35 + 0.65 * glare, life });
  }
}

/** Every tick, once. */
export function showBeams(players) {
  const near = (dimension) => players.filter((p) => p.dimension.id === dimension.id);
  const shining = players.filter(isShining);
  keepWalls(new Set(shining.map((p) => p.id)), players);
  for (const player of shining) {
    const beam = cast(player.dimension, player.getHeadLocation(), player.getViewDirection());
    const viewers = near(player.dimension);
    if (!viewers.every(plain)) trim(player.dimension, beam);
    lightWalls(player, beam, viewers);
    for (const viewer of viewers) show(viewer, beam, viewer.id === player.id);
  }
}
