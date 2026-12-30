// The light of a flashlight on the walls themselves, with Vibrant Visuals. It ignores particles that multiply what is behind
// them, but not models that do: so here, each side that a beam lands on gets a flat, invisible model, lying right in front of
// it, that makes the wall behind it brighter: it multiplies, and is itself far brighter than white. The dark is not quite 0, so there is always something to multiply.
import { system } from "@minecraft/server";

const POWER = 6; // each step doubles the light. At 6, about 50 times brighter

export const MODEL = "backrooms:beam_light";
const MOST = 3; // models for each beam: the side it points at, and the two closest ones around a corner
const SPARE = 40; // ticks that one without a use is kept, unseen, before it goes: at a corner, they come and go all the time

/** @type {Map<string, {sides: Map<string, {model: any, last: number}>, dimension: string}>} */
const lights = new Map(); // player id -> the models of their beam, by the way each one faces

export const plain = (player) => ["Simple", "Fancy"].includes(player.graphicsMode);

let lastError = "";
const remove = (model) => {
  if (model?.isValid) model.remove();
};

export function dropWalls(id) {
  for (const { model } of lights.get(id)?.sides.values() ?? []) remove(model);
  lights.delete(id);
}

/** The players whose light is on, from the main loop, before any of them is drawn. */
export function keepWalls(ids, players) {
  for (const id of [...lights.keys()]) if (!ids.has(id)) dropWalls(id);
  if (system.currentTick % 40 === 0) sweep(players);
}

/** Models that belong to nobody, such as after the scripts were reloaded. There should be none, but they must never pile up. */
function sweep(players) {
  const ours = new Set();
  for (const { sides } of lights.values()) for (const { model } of sides.values()) if (model.isValid) ours.add(model.id);
  for (const dimension of new Set(players.map((p) => p.dimension))) {
    for (const model of dimension.getEntities({ type: MODEL })) if (model.typeId === MODEL && !ours.has(model.id)) remove(model);
  }
}

const axisOf = (v) => (v.x ? 0 : v.y ? 1 : 2);
/**
 * Which of the models to use: a whole circle, or one that stops somewhere: at the corner it is folded around, or where the wall
 * ends. `corner` points to the side that stays, from `share` of its radius on. See SHAPES in
 * tools/make_assets.py. Models are drawn turned around: what is south in the world is north in them.
 */
export function shape(normal, corner, share) {
  const plane = axisOf(normal);
  if (!corner) return plane;
  const cut = axisOf(corner);
  const way = (corner.x || corner.y || -corner.z) > 0 ? 0 : 1;
  const direction = cut > plane ? cut - 1 : cut;
  return 3 + ((plane * 2 + direction) * 2 + way) * 31 + 15 + Math.min(15, Math.max(-15, Math.trunc(share * 16)));
}

/**
 * What is already lit must not be made fifty times brighter: that is a sun. So each level of light where the beam lands halves
 * its strength, and in a lit room nothing is left.
 */
function strength(dimension, { at, normal }, wide) {
  let level = 0;
  const reach = wide * 0.6;
  for (const [a, b] of [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]]) {
    const [x, y, z] = normal.x ? [normal.x * 0.4, a, b] : normal.y ? [a, normal.y * 0.4, b] : [a, b, normal.z * 0.4];
    try {
      level = Math.max(level, dimension.getLightLevel({ x: Math.floor(at.x + x), y: Math.floor(at.y + y), z: Math.floor(at.z + z) }));
    } catch {
      // not loaded, or outside the world
    }
  }
  return Math.max(0, POWER - level);
}

/** Puts the models where this beam lands. Called every tick. */
export function lightWalls(player, { spots, wide }, viewers) {
  if (viewers.every(plain)) return dropWalls(player.id);
  if (lights.get(player.id)?.dimension !== player.dimension.id) dropWalls(player.id);
  let mine = lights.get(player.id);
  if (!mine) lights.set(player.id, (mine = { sides: new Map(), dimension: player.dimension.id }));
  const now = system.currentTick;
  for (const spot of spots.slice(0, MOST)) {
    const { at, normal, corner, away } = spot;
    const side = `${normal.x},${normal.y},${normal.z}`;
    let own = mine.sides.get(side);
    const fresh = !own?.model.isValid;
    if (fresh) {
      own = undefined;
      mine.sides.delete(side);
      if (mine.sides.size >= MOST) {
        const [oldest, { model, last }] = [...mine.sides].sort((a, b) => a[1].last - b[1].last)[0];
        if (last === now) continue;
        remove(model);
        mine.sides.delete(oldest);
      }
    }
    let model = own?.model;
    try {
      if (!model) {
        model = player.dimension.spawnEntity(MODEL, at, { initialRotation: 0 });
      } else model.teleport(at, { rotation: { x: 0, y: 0 } });
      model.setProperty("backrooms:shape", shape(normal, corner, away / wide));
      model.setProperty("backrooms:wide", Math.min(10, wide));
      model.setProperty("backrooms:power", strength(player.dimension, spot, wide));
      // Without Vibrant Visuals they get particles instead, from beams.js.
      if (fresh || now % 20 === 0) {
        for (const viewer of viewers) {
          if (plain(viewer)) viewer.setPropertyOverrideForEntity(model, "backrooms:power", 0);
          else if (!fresh) viewer.clearPropertyOverridesForEntity(model);
        }
      }
      mine.sides.set(side, { model, last: now });
    } catch (error) {
      if (String(error) !== lastError) console.error(`[Backrooms] light: ${(lastError = String(error))}`);
      remove(model); // whatever went wrong, it may not stay behind. The next tick tries again
      mine.sides.delete(side);
    }
  }
  for (const [side, { model, last }] of mine.sides) {
    if (last === now) continue;
    if (now - last < SPARE && model.isValid) {
      if (now - last === 1) model.setProperty("backrooms:power", 0);
      continue;
    }
    remove(model);
    mine.sides.delete(side);
  }
}
