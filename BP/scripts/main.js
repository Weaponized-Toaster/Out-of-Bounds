import {
  BlockPermutation, BlockVolume, CameraShakeType, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus, EasingType,
  EntityDamageCause, EntityInitializationCause, GameMode, HudVisibility, InputPermissionCategory, ItemStack, Player, system, world,
} from "@minecraft/server";
import { getPlayerColorGrading, getPlayerLighting } from "@minecraft/server-graphics";
import {
  AREAS, BUILD, CEILING, FLOOR, PIT_DEPTH, areaAt, canShift, cellAt, cellCentre, chunkBoxes, columnAt, eras, exitIn, findArea, keyAt, lampKey, radioAt, safeSpot, shiftCell, startOver, thingIn, turns, wakeSpot,
} from "./layout.js";
import { showBeams } from "./beams.js";
import { readDesk } from "./papers.js";
import { MODEL } from "./walls.js";
import { busy, dropLight, isShining, load, press, shine } from "./flashlight.js";

const DIMENSION = "backrooms:level_0";
const BUILD_RADIUS = 4; // chunks; fog hides everything past ~3
const FILLS_PER_TICK = 320; // a chunk takes two ticks or so

// ---------- startup ----------
system.beforeEvents.startup.subscribe((event) => {
  event.dimensionRegistry.registerCustomDimension(DIMENSION);
  const registry = event.customCommandRegistry;
  const command = (name, description, action, mandatoryParameters = [], optionalParameters = []) =>
    registry.registerCommand(
      { name, description, mandatoryParameters, optionalParameters, permissionLevel: CommandPermissionLevel.Admin, cheatsRequired: true },
      ({ sourceEntity }, ...values) => {
        if (!(sourceEntity instanceof Player)) return { status: CustomCommandStatus.Failure, message: "Players only." };
        system.run(() => action(sourceEntity, ...values));
        return { status: CustomCommandStatus.Success };
      },
    );
  // For operators, with cheats on. Everyone else has to find their own way in and out.
  command("backrooms:enter", "No-clip into Level 0 from where you stand", enter);
  command("backrooms:leave", "Return to the surface", leave);
  registry.registerEnum("backrooms:area", AREAS);
  command("backrooms:goto", "Go to the closest area of a kind, or with true, the closest one nobody has explored", goTo,
    [{ name: "backrooms:area", type: CustomCommandParamType.Enum }], [{ name: "unexplored", type: CustomCommandParamType.Boolean }]);
  registry.registerEnum("backrooms:item", ["flashlight", "batteries", "almond_water"]);
  command("backrooms:gimme", "Get something that only exists in the Backrooms", giveOurs,
    [{ name: "backrooms:item", type: CustomCommandParamType.Enum }], [{ name: "amount", type: CustomCommandParamType.Integer }]);
  command("backrooms:shift", "Make the rooms behind you rearrange now", shiftNow);
  command("backrooms:reset", "Replace Level 0 with a new one, for everyone, except right around each player", reset);
});

// ---------- building ----------
/** @type {Map<string, {x: number, z: number, count: number, bare?: boolean}>} cells where players have put blocks, by "i,j" */
const disturbed = new Map();
let cachedSeed;
let shiftsLoaded = false;
function seed() {
  cachedSeed ??= world.getDynamicProperty("backrooms:seed");
  if (cachedSeed === undefined) {
    cachedSeed = Math.floor(Math.random() * 0x7fffffff);
    world.setDynamicProperty("backrooms:seed", cachedSeed);
  }
  if (!shiftsLoaded) {
    shiftsLoaded = true;
    const saved = /** @type {string | undefined} */ (world.getDynamicProperty("backrooms:shifts"));
    for (const [cell, count] of JSON.parse(saved ?? "[]")) turns.set(cell, count);
    const before = /** @type {string | undefined} */ (world.getDynamicProperty("backrooms:eras"));
    if (before) eras.push(...JSON.parse(before));
    const left = /** @type {string | undefined} */ (world.getDynamicProperty("backrooms:disturbed"));
    for (const [cell, place] of JSON.parse(left ?? "[]")) disturbed.set(cell, place);
    const strays = /** @type {string | undefined} */ (world.getDynamicProperty("backrooms:strays"));
    for (const [key, at] of JSON.parse(strays ?? "[]")) things.set(key, { ...at, kind: "almond_bottle", stray: true, noticed: false });
  }
  return /** @type {number} */ (cachedSeed);
}

/** @type {Map<string, BlockPermutation>} */
const palette = new Map();
/** @type {BlockPermutation | undefined} */
let air;
/** Turns a layout key such as "ceiling|tile=vent" into a block. */
function block(key) {
  if (key === "air") return (air ??= BlockPermutation.resolve("minecraft:air"));
  let found = palette.get(key);
  if (!found) {
    const [name, states = ""] = key.split("|");
    const value = (text) => (text === "true" ? true : text === "false" ? false : /^\d+$/.test(text) ? Number(text) : text);
    const parsed = Object.fromEntries(states.split(",").filter(Boolean).map((pair) => {
      const [state, text] = pair.split("=");
      return [`backrooms:${state}`, value(text)];
    }));
    palette.set(key, (found = BlockPermutation.resolve(`backrooms:${name}`, /** @type {any} */ (parsed))));
  }
  return found;
}

// What we put in the space people walk through. Anything else in there belongs to a player.
const OURS = ["wall", "wall_base", "wall_pale", "skirting", "door_frame", "arch", "debris", "manila_wall", "brown_wall", "door", "table", "chair", "moulding", "radio", "thin_wall", "almond_bottle", "crate"]
  .map((name) => `backrooms:${name}`);
const built = new Set();

// Which chunks have ever been built, remembered with the world: one property for every 32 x 32 chunks, a bit each.
/** @type {Map<string, Uint32Array>} */
const explored = new Map();
const unsaved = new Set();
function exploredNear(cx, cz) {
  const id = `backrooms:explored:${cx >> 5},${cz >> 5}`;
  let rows = explored.get(id);
  if (!rows) {
    const saved = /** @type {string | undefined} */ (world.getDynamicProperty(id));
    rows = new Uint32Array(32);
    if (saved) rows.set(saved.split(",").map((row) => parseInt(row, 36)));
    explored.set(id, rows);
  }
  return { id, rows };
}
const isExplored = (cx, cz) => (exploredNear(cx, cz).rows[cz & 31] & (1 << (cx & 31))) !== 0;
function explore(cx, cz) {
  if (isExplored(cx, cz)) return;
  const { id, rows } = exploredNear(cx, cz);
  rows[cz & 31] |= 1 << (cx & 31);
  unsaved.add(id);
}
function saveExplored() {
  for (const id of unsaved) world.setDynamicProperty(id, [...(explored.get(id) ?? [])].map((row) => row.toString(36)).join());
  unsaved.clear();
}
const underway = new Map();

/**
 * Builds a chunk, or carries on with one, using at most `budget` fills. Fills only count
 * as finished once the marker is down, so a chunk interrupted halfway simply starts again.
 * @returns {{done: boolean, used: number}}
 */
function ensureChunk(dimension, cx, cz, budget = Infinity) {
  const key = `${cx},${cz}`;
  if (built.has(key)) return { done: true, used: 0 };
  const marker = { x: cx * 16, y: CEILING + 2, z: cz * 16 };
  if (!dimension.isChunkLoaded(marker)) {
    underway.delete(key);
    return { done: false, used: 0 };
  }
  let job = underway.get(key);
  if (!job) {
    const found = dimension.getBlock(marker);
    // Not built since the level was last reset, so whatever is here belongs to the one before.
    const stale = world.getDynamicProperty("backrooms:was_reset") === true && !isExplored(cx, cz);
    if (!stale && found?.typeId === "backrooms:subfloor" && found.permutation.getState("backrooms:build") === BUILD) {
      built.add(key);
      explore(cx, cz);
      return { done: true, used: 0 };
    }
    // The layout has changed since older versions, so take their rooms away first. Those from
    // v0.7 on are made of blocks we can tell apart, so whatever players put down is left alone.
    const floor = dimension.getBlock({ ...marker, y: FLOOR - 1 })?.typeId;
    const old = stale ? (found?.typeId === "backrooms:subfloor" || (floor && floor !== "minecraft:air") ? "air" : "")
      : found?.typeId === "backrooms:subfloor" || floor === "backrooms:subfloor" ? "ours"
      : floor && floor !== "minecraft:air" && floor !== "backrooms:plenum" ? "air" : "";
    underway.set(key, (job = { boxes: chunkBoxes(seed(), cx, cz), next: 0, old }));
    if (old) job.boxes.unshift([cx * 16, FLOOR + 1, cz * 16, cx * 16 + 15, CEILING - 1, cz * 16 + 15, old]);
    if (old && stale) wipe(dimension, job.boxes, cx * 16, cz * 16);
  }
  let used = 0;
  while (job.next < job.boxes.length && used < budget) {
    const [x0, y0, z0, x1, y1, z1, name] = job.boxes[job.next++];
    const low = Math.max(y0, dimension.heightRange.min); // shafts go as deep as the dimension allows
    const volume = new BlockVolume({ x: x0, y: low, z: z0 }, { x: x1, y: y1, z: z1 });
    if (name === "ours") dimension.fillBlocks(volume, block("air"), { blockFilter: { includeTypes: OURS } });
    else dimension.fillBlocks(volume, block(name));
    used += 1 + Math.floor(((x1 - x0 + 1) * (y1 - low + 1) * (z1 - z0 + 1)) / 2000); // a deep fill is more work
  }
  const done = job.next >= job.boxes.length;
  if (done) {
    underway.delete(key);
    built.add(key);
    explore(cx, cz);
    if (job.old) offTheEdge(dimension, cx, cz);
  }
  return { done, used };
}

/** Whatever is above and below the rooms goes too, and anything lying about in them. */
function wipe(dimension, boxes, x, z) {
  boxes.unshift([x, FLOOR - PIT_DEPTH, z, x + 15, FLOOR - 1, z + 15, "air"], [x, CEILING, z, x + 15, CEILING + 100, z + 15, "air"]);
  const { min, max } = dimension.heightRange;
  for (const entity of dimension.getEntities({ location: { x, y: min, z }, volume: { x: 15, y: max - min, z: 15 }, excludeTypes: ["minecraft:player"] })) {
    if (!isVanillaMob(entity)) entity.remove();
  }
}

/** A rebuilt room can have a hole where someone was standing. That one is not their fault. */
function offTheEdge(dimension, cx, cz) {
  for (const player of world.getAllPlayers()) {
    const x = Math.floor(player.location.x);
    const z = Math.floor(player.location.z);
    if (player.dimension.id !== dimension.id || x >> 4 !== cx || z >> 4 !== cz) continue;
    if (columnAt(seed(), x, z).hole) backToFloor(player);
  }
}

function backToFloor(player) {
  const { x, z } = safeSpot(seed(), Math.floor(player.location.x), Math.floor(player.location.z));
  player.teleport({ x: x + 0.5, y: FLOOR + 1, z: z + 0.5 });
}

// Chunk offsets sorted nearest-first, so the floor under you always comes first.
const OFFSETS = [];
for (let x = -BUILD_RADIUS; x <= BUILD_RADIUS; x++) {
  for (let z = -BUILD_RADIUS; z <= BUILD_RADIUS; z++) OFFSETS.push([x, z]);
}
OFFSETS.sort((a, b) => a[0] ** 2 + a[1] ** 2 - (b[0] ** 2 + b[1] ** 2));

function buildAround(player) {
  const px = Math.floor(player.location.x / 16);
  const pz = Math.floor(player.location.z / 16);
  let budget = FILLS_PER_TICK;
  for (const [dx, dz] of OFFSETS) {
    if (built.has(`${px + dx},${pz + dz}`)) continue;
    budget -= ensureChunk(player.dimension, px + dx, pz + dz, budget).used;
    if (budget <= 0) return;
  }
}

// ---------- going in and out ----------
const travelling = new Set();

async function withLoadedArea(player, dimension, x, z, action) {
  const id = `backrooms:${player.id}`;
  const manager = world.tickingAreaManager;
  if (manager.hasTickingArea(id)) manager.removeTickingArea(id);
  await manager.createTickingArea(id, {
    dimension, from: { x: x - 16, y: FLOOR, z: z - 16 }, to: { x: x + 16, y: FLOOR, z: z + 16 },
  });
  try {
    await action();
  } finally {
    if (manager.hasTickingArea(id)) manager.removeTickingArea(id);
  }
}

async function travel(player, action) {
  if (travelling.has(player.id)) return;
  travelling.add(player.id);
  try {
    player.playSound("backrooms.slip");
    player.camera.addShake({ type: CameraShakeType.Rotational, intensity: 0.4, duration: 1 });
    player.camera.fade({
      fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0.6, holdTime: 3, fadeOutTime: 2 },
    });
    await system.waitTicks(14);
    await action();
    await system.waitTicks(20);
  } catch (error) {
    console.error(`[Backrooms] travel failed: ${error}`);
    if (player.isValid) player.sendMessage("The wall holds. (Backrooms error: see content log)");
  } finally {
    travelling.delete(player.id);
  }
}

const roll = () => Math.floor((Math.random() - 0.5) * 40000);

// People who go in from about the same spot at about the same time are a group: Group1, Group2 and so on. It lasts
// for as long as they are in the Backrooms, whichever level that is, and leaving the Backrooms is leaving the group.
// Level 0 still scatters them. As on the wiki, it is in the level after it that they tend to end up near each other.
const GROUP_REACH = 8; // blocks
const GROUP_WAIT = 300; // ticks, 15 seconds: long enough to watch a friend vanish and follow
let entries = []; // who went in lately, from where
function group(player) {
  const { dimension, location: { x, y, z } } = player;
  const now = system.currentTick;
  entries = entries.filter((entry) => entry.player.isValid && entry.player.id !== player.id && now - entry.tick <= GROUP_WAIT);
  const others = entries.filter((entry) => entry.from === dimension.id
    && Math.hypot(entry.x - x, entry.y - y, entry.z - z) <= GROUP_REACH
    && (entry.player.dimension.id === DIMENSION || travelling.has(entry.player.id))).map((entry) => entry.player);
  entries.push({ player, from: dimension.id, x, y, z, tick: now });
  let name;
  if (others.length) {
    name = others.map((other) => other.getDynamicProperty("backrooms:group")).find((theirs) => theirs);
    if (!name) {
      const count = Number(world.getDynamicProperty("backrooms:groups") ?? 0) + 1;
      world.setDynamicProperty("backrooms:groups", count);
      name = `Group${count}`;
    }
    for (const other of others) if (!other.getDynamicProperty("backrooms:group")) other.setDynamicProperty("backrooms:group", name);
    console.info(`[Backrooms] ${name}: ${player.name} went in with ${others.map((other) => other.name).join(", ")}`);
  }
  player.setDynamicProperty("backrooms:group", name);
}

/** However they got out: the exit, a command, dying. Someone still on their way in or out keeps their group. */
function ungroup(player) {
  if (player.dimension.id.startsWith("backrooms:") || travelling.has(player.id)) return;
  if (player.getDynamicProperty("backrooms:group")) player.setDynamicProperty("backrooms:group", undefined);
}

function enter(player) {
  if (player.dimension.id === DIMENSION || travelling.has(player.id)) return;
  group(player);
  // Everyone lands somewhere different. You arrive alone, and never straight into the worst of it.
  let x;
  let z;
  do [x, z] = [roll(), roll()]; while (["dark", "holes", "manila"].includes(cellCentre(seed(), x, z).zone));
  arrive(player, safeSpot(seed(), x, z));
}

/** Measured from where you are standing, whichever dimension that is in. */
function goTo(player, area, unexplored = false) {
  const fresh = ({ x, z }) => {
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (isExplored((x >> 4) + dx, (z >> 4) + dz)) return false;
    return true;
  };
  const spot = findArea(seed(), area, Math.floor(player.location.x), Math.floor(player.location.z), unexplored ? fresh : undefined);
  if (spot) arrive(player, spot);
  else player.sendMessage(`Could not find ${unexplored ? "an unexplored" : "a"} "${area}" anywhere near here.`);
}

/** A new Level 0. Only what is around the people in it stays: they should not notice a thing until they walk on. */
function reset(player) {
  if (travelling.size || dreaming.size) return player.sendMessage("Someone is on their way in or out. Try again in a moment.");
  const old = seed();
  const centres = world.getAllPlayers().filter((other) => other.dimension.id === DIMENSION)
    .map(({ location: { x, z } }) => [Math.floor(x / 16), Math.floor(z / 16)]);
  const stays = (cx, cz) => centres.some(([x, z]) => Math.abs(cx - x) <= BUILD_RADIUS && Math.abs(cz - z) <= BUILD_RADIUS);
  startOver(old, centres.map(([x, z]) => ({
    x0: (x - BUILD_RADIUS) * 16, z0: (z - BUILD_RADIUS) * 16, x1: (x + BUILD_RADIUS + 1) * 16, z1: (z + BUILD_RADIUS + 1) * 16,
  })));
  do cachedSeed = Math.floor(Math.random() * 0x7fffffff); while (cachedSeed === old);
  // Forget every chunk but the ones that stay. The rest are cleared and built anew when someone comes near.
  underway.clear();
  explored.clear();
  unsaved.clear();
  for (const id of world.getDynamicPropertyIds()) if (id.startsWith("backrooms:explored:")) world.setDynamicProperty(id, undefined);
  for (const key of built) {
    const [cx, cz] = key.split(",").map(Number);
    if (stays(cx, cz)) explore(cx, cz);
    else built.delete(key);
  }
  for (const [key, { x, z }] of disturbed) if (!stays(x >> 4, z >> 4)) disturbed.delete(key);
  for (const [key, { x, z }] of things) if (!stays(x >> 4, z >> 4)) things.delete(key);
  rested.clear();
  saveStrays();
  world.setDynamicProperty("backrooms:seed", cachedSeed);
  world.setDynamicProperty("backrooms:eras", JSON.stringify(eras));
  world.setDynamicProperty("backrooms:shifts", JSON.stringify([...turns]));
  world.setDynamicProperty("backrooms:was_reset", true);
  saveDisturbed();
  saveExplored();
  player.sendMessage(centres.length ? "Level 0 has been reset. Only the area around you is still the same." : "Level 0 has been reset.");
}

/** @param {{x: number, z: number, yaw?: number}} spot */
function arrive(player, spot) {
  travel(player, async () => {
    const { x: homeX, z: homeZ } = player.location;
    const target = world.getDimension(DIMENSION);
    await withLoadedArea(player, target, spot.x, spot.z, async () => {
      const cx = Math.floor(spot.x / 16);
      const cz = Math.floor(spot.z / 16);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          ensureChunk(target, cx + dx, cz + dz);
          await system.waitTicks(1);
        }
      }
      if (!built.has(`${cx},${cz}`)) throw new Error("arrival chunk did not load");
      if (!player.isValid) return;
      if (player.dimension.id === "minecraft:overworld") {
        player.setDynamicProperty("backrooms:home", { x: homeX, y: 0, z: homeZ });
      }
      player.teleport({ x: spot.x + 0.5, y: FLOOR + 1, z: spot.z + 0.5 }, {
        dimension: target, ...(spot.yaw === undefined ? {} : { rotation: { x: 0, y: spot.yaw } }),
      });
      await system.waitTicks(10);
    });
  });
}

function leave(player) {
  if (player.dimension.id !== DIMENSION) return;
  travel(player, async () => {
    const overworld = world.getDimension("minecraft:overworld");
    const saved = /** @type {import("@minecraft/server").Vector3 | undefined} */ (player.getDynamicProperty("backrooms:home"));
    const home = saved ?? world.getDefaultSpawnLocation();
    const x = Math.floor(home.x);
    const z = Math.floor(home.z);
    await withLoadedArea(player, overworld, x, z, async () => {
      if (!player.isValid) return;
      // Surface, not the original spot: that one was inside a wall.
      const top = overworld.getTopmostBlock({ x, z });
      player.teleport({ x: x + 0.5, y: (top?.location.y ?? 100) + 1, z: z + 0.5 }, { dimension: overworld });
      await system.waitTicks(10);
    });
  });
}

// Being stuck inside a block in the overworld is the way in.
world.beforeEvents.entityHurt.subscribe(
  (event) => {
    const player = event.hurtEntity;
    if (player.typeId === MODEL) event.cancel = true; // the light of a flashlight lies against walls, and sometimes in them
    if (!(player instanceof Player)) return;
    if (travelling.has(player.id) || dreaming.has(player.id)) {
      event.cancel = true;
    } else if (event.damageSource.cause !== EntityDamageCause.suffocation) {
      return;
    } else if (player.dimension.id === "minecraft:overworld") {
      event.cancel = true;
      system.run(() => enter(player));
    }
  },
  { allowedDamageCauses: [EntityDamageCause.suffocation, EntityDamageCause.fall, EntityDamageCause.entityAttack, EntityDamageCause.projectile] },
);

// It can also just happen, to anyone, anywhere, for no reason. It almost certainly never will.
const PER_BLOCK = 1 / 5_000_000; // chance for every block walked, swum or ridden
const PER_LANDING = 1 / 200_000; // and for every fall of three blocks or more
const steps = new Map(); // player id -> where they were, and how high they were when they started to fall
function stumble(player) {
  const { x, y, z } = player.location;
  const last = steps.get(player.id);
  const air = player.isFalling || player.isFlying || player.isGliding;
  const now = { x, z, top: air ? Math.max(y, last?.top ?? y) : y };
  steps.set(player.id, now);
  if (!last || air || travelling.has(player.id) || player.getGameMode() === GameMode.Spectator) return;
  const moved = Math.hypot(x - last.x, z - last.z);
  const odds = moved > 3 ? 0 : moved * PER_BLOCK + (last.top - y >= 3 ? PER_LANDING : 0); // more than that in a tick is a teleport
  if (odds && Math.random() < odds) enter(player);
}

// ---------- the way out ----------
// Nobody ever wrote down a way back to the real world, so this one is ours. Somewhere there is a stretch of wall
// that is not really there. Now and then it fails to look like a wall, and from behind it comes music from home.
const EARSHOT = 40;
const homesick = new Map(); // player id -> the music they can hear
const blinks = new Map(); // exit -> when it next changes, and how much of this fit is left
function wayOut(player) {
  if (travelling.has(player.id)) return;
  const { x, y, z } = player.location;
  if (y > FLOOR && y < CEILING && columnAt(seed(), Math.floor(x), Math.floor(z)).thin) return leave(player);
  if (system.currentTick % 2 === 0) shimmer(player);
  if (system.currentTick % 10) return;
  const { i, j } = cellAt(seed(), Math.floor(x), Math.floor(z));
  let far = Infinity;
  let exit;
  for (let a = i - 7; a <= i + 7; a++) {
    for (let b = j - 7; b <= j + 7; b++) {
      const [first] = exitIn(seed(), a, b);
      const away = first ? Math.hypot(first.x + 0.5 - x, first.z + 0.5 - z) : Infinity;
      if (away < far) [far, exit] = [away, [a, b]];
    }
  }
  let song = homesick.get(player.id);
  if (!exit || far > EARSHOT) {
    if (far > EARSHOT + 6) hushHome(player); // a little further, so that it does not start over at every step
    else if (song) {
      song.sound.setVolume(0);
      song.near = false;
    }
    return;
  }
  if (!song) {
    const sound = player.playSound("backrooms.home", { loopCount: -1 });
    sound.setVolume(0);
    homesick.set(player.id, (song = { sound, exit, near: false }));
  }
  song.exit = exit;
  song.near = far < 18; // the lights quieten down
  song.sound.fade(0.5, (1 - far / EARSHOT) ** 1.4); // warmer, warmer
}
function hushHome(player) {
  const song = homesick.get(player.id);
  if (!song) return;
  song.sound.stop();
  homesick.delete(player.id);
  if ([...homesick.values()].some(({ exit }) => exit.join() === song.exit.join())) return; // someone else is still there
  blinks.delete(song.exit.join());
  tear(song.exit, 0);
}
/** The exit someone is near: a wall like any other, until for a moment it is not. */
function shimmer(player) {
  const exit = homesick.get(player.id)?.exit;
  if (!exit) return;
  const key = exit.join();
  const state = blinks.get(key) ?? { due: system.currentTick + 20, left: 0 };
  blinks.set(key, state);
  if (system.currentTick < state.due) return;
  if (state.left > 0) {
    state.left--;
    tear(exit, state.left ? 0.5 : 0); // the last one puts everything back
    state.due = system.currentTick + (state.left ? 2 + 2 * Math.floor(Math.random() * 2) : 24 + Math.floor(Math.random() * 60));
  } else state.left = 4 + Math.floor(Math.random() * 5);
}
/** Breaks up some of an exit, each block in its own way, or with 0 makes it whole again. */
function tear([i, j], amount) {
  const dimension = world.getDimension(DIMENSION);
  for (const { side, x, z } of exitIn(seed(), i, j)) {
    for (let y = FLOOR + 1; y < CEILING; y++) {
      const there = dimension.getBlock({ x, y, z });
      if (there?.typeId !== "backrooms:thin_wall") continue;
      const glitch = Math.random() < amount ? 1 + Math.floor(Math.random() * 3) : 0;
      there.setPermutation(block(`thin_wall|low=${y === FLOOR + 1},glitch=${glitch}`));
      if (!glitch) continue;
      const across = 0.5 + (Math.random() < 0.5 ? -1 : 1) * (0.53 + Math.random() * 0.06); // just clear of either face
      const along = Math.random();
      dimension.spawnParticle("backrooms:sliver", { x: x + (side ? along : across), y: y + Math.random(), z: z + (side ? across : along) });
    }
  }
}

// ---------- things to find ----------
// Bottles of Almond Water, and boxes of what people had with them. They wait for as long as nobody has seen them.
// Once someone has, they are like the rest of the level: look away, and they may not be there any more.
/** @type {Map<string, {x: number, z: number, kind: string, noticed: boolean, stray?: boolean}>} known, by "x,z"; strays are bottles that have moved */
const things = new Map();
const MOST_STRAYS = 60;
const SMELL = "\u00a7r\u00a75\u00a7osmells like almonds";
const saveStrays = () => world.setDynamicProperty("backrooms:strays",
  JSON.stringify([...things].filter(([, { stray }]) => stray).slice(-MOST_STRAYS).map(([key, { x, z }]) => [key, { x, z }])));

function forget(key) {
  const { stray } = things.get(key) ?? {};
  things.delete(key);
  if (stray) saveStrays();
}

/** Can they really see it? In front of them, close enough, and nothing in between. */
function sees(player, { x, z }) {
  const eye = player.getHeadLocation();
  const to = { x: x + 0.5 - eye.x, y: FLOOR + 1.3 - eye.y, z: z + 0.5 - eye.z };
  const far = Math.hypot(to.x, to.y, to.z);
  if (far > 24) return false;
  const view = player.getViewDirection();
  if ((view.x * to.x + view.y * to.y + view.z * to.z) / far < 0.75) return false;
  const hit = player.dimension.getBlockFromRay(eye, { x: to.x / far, y: to.y / far, z: to.z / far }, { maxDistance: far + 1 });
  return hit !== undefined && hit.block.location.x === x && hit.block.location.z === z;
}

function watchThings(player) {
  if (system.currentTick % 5) return;
  const { dimension, location } = player;
  const { i, j } = cellAt(seed(), Math.floor(location.x), Math.floor(location.z));
  for (let a = i - 3; a <= i + 3; a++) {
    for (let b = j - 3; b <= j + 3; b++) {
      const thing = thingIn(seed(), a, b);
      if (thing && !things.has(`${thing.x},${thing.z}`)) things.set(`${thing.x},${thing.z}`, { ...thing, noticed: false });
    }
  }
  for (const [key, thing] of [...things]) {
    const far = Math.hypot(thing.x - location.x, thing.z - location.z);
    if (far > 40) {
      if (!thing.stray && !world.getAllPlayers().some((other) => Math.hypot(thing.x - other.location.x, thing.z - other.location.z) < 40)) things.delete(key);
      continue;
    }
    const at = { x: thing.x, y: FLOOR + 1, z: thing.z };
    const there = dimension.getBlock(at);
    if (!there || there.typeId !== `backrooms:${thing.kind}`) {
      if (there && thing.stray) forget(key);
      continue;
    }
    if (!thing.noticed) thing.noticed = sees(player, thing);
    // Water is the more restless of the two: about two seconds unwatched, against five for a box.
    else if (Math.random() < (thing.kind === "crate" ? 0.05 : 0.125) && unobserved(dimension, thing.x + 0.5, thing.z + 0.5, 3)) {
      there.setPermutation(block("air"));
      forget(key);
      if (thing.kind === "almond_bottle" && Math.random() < 0.6) reappear(dimension, thing);
    }
  }
}

/** A bottle turns up somewhere else nearby, unseen. If there is no good place, it is simply gone. */
function reappear(dimension, { x, z }) {
  for (let n = 0; n < 12; n++) {
    const angle = Math.random() * Math.PI * 2;
    const reach = 8 + Math.random() * 12;
    const to = { x: Math.floor(x + Math.cos(angle) * reach), y: FLOOR + 1, z: Math.floor(z + Math.sin(angle) * reach) };
    if (!built.has(`${to.x >> 4},${to.z >> 4}`) || !unobserved(dimension, to.x + 0.5, to.z + 0.5, 6)) continue;
    const column = columnAt(seed(), to.x, to.z);
    if (column.shape !== "air" || column.hole || column.manila || column.depth || dimension.getBlock(to)?.typeId !== "minecraft:air") continue;
    dimension.setBlockPermutation(to, block("almond_bottle"));
    things.set(`${to.x},${to.z}`, { x: to.x, z: to.z, kind: "almond_bottle", stray: true, noticed: false });
    return saveStrays();
  }
}

/** Our items are hidden from the creative inventory, and /give did not offer them either. */
function giveOurs(player, name, amount = 1) {
  const item = new ItemStack(`backrooms:${name}`);
  const most = item.maxAmount;
  item.amount = Math.min(Math.max(amount, 1), most);
  if (name === "almond_water") item.setLore([SMELL]);
  if (name === "flashlight") load(item);
  hand(player, item);
}

/** Into their inventory, or at their feet if it is full. */
function hand(player, item) {
  const bag = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"));
  const left = bag?.container ? bag.container.addItem(item) : item;
  if (left) player.dimension.spawnItem(left, player.location);
}

/** Taking a bottle, or opening a box. */
function take(player, { x, y, z }) {
  const there = player.dimension.getBlock({ x, y, z });
  const kind = there?.typeId;
  if (kind !== "backrooms:almond_bottle" && kind !== "backrooms:crate") return; // someone else was quicker
  const loot = kind === "backrooms:crate" ? world.getLootTableManager().getLootTable("backrooms/crate") : undefined;
  const found = loot ? world.getLootTableManager().generateLootFromTable(loot) ?? [] : kind === "backrooms:crate" ? [] : [new ItemStack("backrooms:almond_water")];
  for (const item of found) if (item.typeId === "backrooms:almond_water") item.setLore([SMELL]);
  for (const item of found) if (item.typeId === "backrooms:flashlight") load(item, 0.2 + Math.random() * 0.6); // someone has been using it
  if (!found.length) throw new Error("the crate has no loot");
  there.setPermutation(block("air"));
  forget(`${x},${z}`);
  if (kind === "backrooms:crate") {
    for (const item of found) player.dimension.spawnItem(item, { x: x + 0.5, y: y + 0.4, z: z + 0.5 });
    player.dimension.playSound("dig.wood", { x, y, z }, { pitch: 0.7 });
    return;
  }
  const bag = /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"));
  const left = bag?.container ? bag.container.addItem(found[0]) : found[0];
  if (left) player.dimension.spawnItem(left, { x: x + 0.5, y: y + 0.4, z: z + 0.5 });
  player.dimension.playSound("random.pop", { x, y, z });
}

world.afterEvents.itemCompleteUse.subscribe(({ source, itemStack }) => {
  if (itemStack.typeId === "backrooms:almond_water") source.addEffect("regeneration", 100, { amplifier: 1, showParticles: false });
});

// ---------- atmosphere ----------
const hums = new Map();
const pianos = new Map();
const quiet = new Map(); // player id -> the area whose sound they are hearing
const nextNoise = new Map();
const flickering = new Set();

function startAtmosphere(player) {
  hums.set(player.id, player.playSound("backrooms.hum", { loopCount: -1 }));
  player.playMusic("backrooms.silence", { loop: true, fade: 0.5 }); // no music in here but our own
  nextNoise.set(player.id, system.currentTick + 900);
  nextShift.set(player.id, system.currentTick + 200);
}

function stopAtmosphere(player) {
  hums.get(player.id)?.stop();
  hushHome(player);
  player.stopMusic(); // the silence: from here on the game chooses again
  pianos.get(player.id)?.sound.stop();
  falling.get(player.id)?.stop();
  for (const map of [hums, pianos, quiet, falling]) map.delete(player.id);
  player.fogSettings.remove("backrooms");
}

/** The lights hum everywhere they work. Blackout Zones are silent, and in the Manila Room there is only the radio. */
function soundscape(player, area) {
  const now = area === "dark" || area === "manila" ? area : homesick.get(player.id)?.near ? "home" : "hum";
  if (now === (quiet.get(player.id) ?? "hum")) return;
  quiet.set(player.id, now);
  hums.get(player.id)?.fade(2, now === "hum" ? 1 : now === "home" ? 0.35 : 0);
}

const RADIO_REACH = 20;
/** The piano comes from the radio in the corner. From outside, through the walls, it is faint. */
function radio(player, area) {
  const { x, z } = player.location;
  const at = radioAt(seed(), Math.floor(x), Math.floor(z));
  const far = at ? Math.hypot(at.x + 0.5 - x, at.z + 0.5 - z) : Infinity;
  let playing = pianos.get(player.id);
  if (playing && (!at || far > RADIO_REACH + 4 || playing.key !== `${at.x},${at.z}`)) {
    playing.sound.stop();
    pianos.delete(player.id);
    playing = undefined;
  }
  if (!at || far > RADIO_REACH) return;
  const level = area === "manila" ? 1 : 0.3;
  if (!playing) {
    const sound = player.playSound("backrooms.piano", { loopCount: -1, location: { x: at.x + 0.5, y: FLOOR + 2, z: at.z + 0.5 } });
    sound.setVolume(0);
    pianos.set(player.id, (playing = { sound, key: `${at.x},${at.z}`, level: 0 }));
  }
  if (playing.level === level) return;
  playing.level = level;
  playing.sound.fade(1.5, level);
}

// Vibrant Visuals look. Set per player, so the Overworld is never affected.
// Each kind of area has its own mood, and the picture drifts between them as you walk.
/** @type {Record<string, {fog: string, look: number[]}>} look = [ambient, saturation, contrast, red, green, blue] */
const MOODS = {
  halls: { fog: "backrooms:level_0", look: [0.12, 0.96, 1.2, 1, 0.99, 0.95] },
  rooms: { fog: "backrooms:level_0", look: [0.13, 0.94, 1.18, 1, 1, 0.98] },
  open: { fog: "backrooms:level_0_open", look: [0.16, 0.86, 1.12, 0.97, 1, 0.96] }, // washed out, exposed
  pillars: { fog: "backrooms:level_0_open", look: [0.14, 0.82, 1.16, 0.96, 1, 0.97] }, // bigger, emptier
  holes: { fog: "backrooms:level_0_holes", look: [0.09, 0.84, 1.26, 0.98, 1, 0.94] }, // hard light, black pits
  manila: { fog: "backrooms:level_0", look: [0.19, 1.04, 1.06, 1.03, 1, 0.94] }, // warm: the one kind place
  dark: { fog: "backrooms:level_0_dark", look: [0.002, 0.6, 1.4, 0.3, 0.33, 0.37] }, // next to nothing: feel your way. Not 0, so that a flashlight has something to brighten
  beam: { fog: "backrooms:level_0_beam", look: [0.002, 0.9, 1.25, 0.8, 0.8, 0.78] }, // the same, by flashlight: it is no lamp, and only shows what it points at
};
const DRIFT = 0.06; // share of the remaining difference covered every other tick (about 3 seconds in all)
const PLUNGE = 0.24; // the same, into a Blackout Zone: well under a second
const looks = new Map();

function applyLook(player, area) {
  let state = looks.get(player.id);
  if (state && system.currentTick % 2) return;
  const mood = MOODS[area];
  const pace = area === "beam" || state?.fog === MOODS.beam.fog ? 1 : area === "dark" ? PLUNGE : DRIFT; // a switch is a switch
  if (state?.fog !== mood.fog) {
    player.fogSettings.remove("backrooms");
    player.fogSettings.push(mood.fog, "backrooms");
  }
  if (!state) {
    const biome = player.dimension.getBiome(player.location);
    const lighting = getPlayerLighting(biome, player);
    // Sealed indoors: no sun, moon or sky. Only the ceiling lights and a faint warm fill.
    lighting.setSunIlluminance(0);
    lighting.setMoonIlluminance(0);
    lighting.setSkyIntensity(0.1);
    lighting.setAmbientColor({ red: 1, green: 0.93, blue: 0.74 });
    lighting.setEmissiveDesaturation(0); // keep the tint of coloured tubes
    looks.set(player.id, (state = { biome, fog: mood.fog, look: [] }));
  }
  state.fog = mood.fog;
  const next = mood.look.map((goal, n) => {
    const now = state.look[n] ?? goal;
    return Math.abs(goal - now) < 0.003 ? goal : now + (goal - now) * pace;
  });
  if (next.every((value, n) => value === state.look[n])) return; // settled: nothing to send
  state.look = next;
  const [ambient, saturation, contrast, red, green, blue] = next;
  getPlayerLighting(state.biome, player).setAmbientIlluminance(ambient);
  const grading = getPlayerColorGrading(state.biome, player);
  grading.setMidtonesSaturation({ x: saturation, y: saturation, z: saturation });
  grading.setMidtonesContrast({ x: contrast, y: contrast, z: contrast });
  grading.setMidtonesGain({ x: red, y: green, z: blue });
}

function removeLook(player) {
  const state = looks.get(player.id);
  if (!state) return;
  looks.delete(player.id);
  const lighting = getPlayerLighting(state.biome, player);
  lighting.resetSunIlluminance();
  lighting.resetMoonIlluminance();
  lighting.resetSkyIntensity();
  lighting.resetAmbientColor();
  lighting.resetAmbientIlluminance();
  lighting.resetEmissiveDesaturation();
  const grading = getPlayerColorGrading(state.biome, player);
  grading.resetMidtonesSaturation();
  grading.resetMidtonesContrast();
  grading.resetMidtonesGain();
}

/** Specks drifting through the light. Only this player's game draws them. */
function dust(player) {
  if (system.currentTick % 40) return;
  const { x, z } = player.location;
  player.spawnParticle("backrooms:dust", { x, y: FLOOR + 3, z });
}

/** Rebuilt rooms can put a wall where someone is standing. Move them to the middle of the room. */
function unstick(player) {
  if (system.currentTick % 10) return;
  const x = Math.floor(player.location.x);
  const z = Math.floor(player.location.z);
  const { y } = player.location;
  if (y < FLOOR + 1 || y >= CEILING - 1 || !built.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`)) return;
  const column = columnAt(seed(), x, z);
  if (column.shape !== "wall" || column.thin) return;
  if (/^backrooms:.*wall/.test(player.dimension.getBlock({ x, y: Math.floor(y), z })?.typeId ?? "")) backToFloor(player);
}

// ---------- falling in ----------
const falling = new Map(); // player id -> the sound of the air going past
const dreaming = new Set();
const UNFINISHED = "backrooms:dreaming"; // saved with the player, in case the scene is cut short

function pits(player) {
  if (dreaming.has(player.id)) return;
  const { x, y, z } = player.location;
  if (y >= FLOOR - 1) {
    falling.get(player.id)?.stop();
    falling.delete(player.id);
    return;
  }
  if (!columnAt(seed(), Math.floor(x), Math.floor(z)).hole) {
    if (y < FLOOR - 4) backToFloor(player); // safety net: never let anyone fall out of the bottom
    return;
  }
  if (player.getGameMode() === GameMode.Spectator) return;
  if (!falling.has(player.id)) falling.set(player.id, player.playSound("backrooms.fall"));
  // Black out well above the bottom: by then they drop almost three blocks a tick.
  if (y < Math.max(FLOOR - PIT_DEPTH, player.dimension.heightRange.min) + 24) wakeUp(player, Math.floor(x), Math.floor(z));
}

/** Nothing about the scene may outlive it: give back sight, movement and the screen, whatever happened. */
function endDream(player) {
  dreaming.delete(player.id);
  if (!player.isValid) return; // they left: greet() sees to it when they come back
  for (const undo of [
    () => player.camera.clear(),
    () => player.removeEffect("invisibility"),
    () => player.onScreenDisplay.resetHudElementsVisibility(),
    () => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, true),
    () => player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, true),
    () => hums.get(player.id)?.fade(1, 1),
    () => player.setDynamicProperty(UNFINISHED, undefined),
  ]) {
    try {
      undo();
    } catch (error) {
      console.error(`[Backrooms] waking up: ${error}`);
    }
  }
}

const SEATED = 1.12; // eye height sitting on the floor; much lower looks like lying face down

/**
 * You fall. It goes dark. Some time later you are sitting against a wall, a little way from the
 * holes. Who took you out, and how, is never explained.
 */
async function wakeUp(player, x, z) {
  dreaming.add(player.id);
  const black = { red: 0, green: 0, blue: 0 };
  const here = () => player.isValid && player.dimension.id === DIMENSION;
  try {
    player.setDynamicProperty(UNFINISHED, true);
    // Dark, all at once, and with it every sound.
    player.camera.fade({ fadeColor: black, fadeTime: { fadeInTime: 0.1, holdTime: 9, fadeOutTime: 1 } });
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Movement, false);
    player.inputPermissions.setPermissionCategory(InputPermissionCategory.Camera, false);
    player.onScreenDisplay.setHudVisibility(HudVisibility.Hide);
    hums.get(player.id)?.fade(0.1, 0);
    falling.get(player.id)?.stop();
    falling.delete(player.id);
    await system.waitTicks(4);
    if (!here()) return;

    const spot = wakeSpot(seed(), x, z, Math.random());
    const floor = FLOOR + 1;
    const angle = (spot.yaw * Math.PI) / 180;
    /** The camera, some way in front of where they sit. Yaw and position end exactly where first person begins. */
    const see = (height, forward, pitch, seconds = 0, turn = 0) => player.camera.setCamera("minecraft:free", {
      location: { x: spot.x - Math.sin(angle) * forward, y: floor + height, z: spot.z + Math.cos(angle) * forward },
      rotation: { x: pitch, y: spot.yaw + turn },
      ...(seconds ? { easeOptions: { easeTime: seconds, easeType: EasingType.InOutSine } } : {}),
    });
    player.teleport({ x: spot.x, y: floor, z: spot.z }, { rotation: { x: 5, y: spot.yaw } });
    player.addEffect("invisibility", 600, { showParticles: false }); // the camera sits where their body is
    see(SEATED - 0.08, 0.1, 50, 0, 14); // slumped, chin on chest

    // A long pause. Somebody is there for part of it.
    await system.waitTicks(30);
    if (!here()) return;
    player.playSound("backrooms.drag");
    await system.waitTicks(108);
    if (!here()) return;

    // Eyes open, close, and open again.
    player.playSound("backrooms.ringing");
    player.camera.fade({ fadeColor: black, fadeTime: { fadeInTime: 0, holdTime: 0.2, fadeOutTime: 1.6 } });
    hums.get(player.id)?.fade(6, 1);
    await system.waitTicks(26);
    if (!here()) return;
    player.camera.fade({ fadeColor: black, fadeTime: { fadeInTime: 0.35, holdTime: 0.5, fadeOutTime: 2.4 } });
    await system.waitTicks(24);
    if (!here()) return;
    see(SEATED, 0.05, 14, 3, -6); // the head comes up, and there they are
    await system.waitTicks(66);
    if (!here()) return;
    see(SEATED, 0.05, 11, 1.6, 12); // a look round
    await system.waitTicks(40);
    if (!here()) return;

    // Up: lean forward, then stand.
    see(SEATED + 0.08, 0.32, 28, 0.9, 4);
    await system.waitTicks(18);
    if (!here()) return;
    player.playSound("backrooms.stand");
    see(1.62, 0, 5, 1.5);
    await system.waitTicks(32);
  } catch (error) {
    console.error(`[Backrooms] falling scene: ${error}`);
    if (here() && player.location.y < FLOOR) backToFloor(player);
    if (player.isValid) player.camera.fade({ fadeColor: black, fadeTime: { fadeInTime: 0, holdTime: 0, fadeOutTime: 0.5 } });
  } finally {
    endDream(player);
  }
}

/** Someone who left, or a script reload, in the middle of the scene: they must not stay frozen. */
const greeted = new Set();
function greet(player) {
  if (greeted.has(player.id)) return;
  greeted.add(player.id);
  if (!player.getDynamicProperty(UNFINISHED)) return;
  endDream(player);
  player.camera.fade({ fadeColor: { red: 0, green: 0, blue: 0 }, fadeTime: { fadeInTime: 0, holdTime: 0, fadeOutTime: 1 } });
}

// ---------- Peripheral Shift ----------
// What nobody is looking at does not stay the same. One cell at a time: walls, doorways, columns.
const nextShift = new Map();
const MOST_SHIFTED = 1800; // cells remembered; past this only those keep changing (the save has a size limit)

/** Could anyone see this place change? Generous: it has to be well behind them, and not close. */
function unobserved(dimension, x, z, closest = 14) {
  return world.getAllPlayers().every((player) => {
    if (player.dimension.id !== dimension.id) return true;
    const dx = x - player.location.x;
    const dz = z - player.location.z;
    const far = Math.hypot(dx, dz);
    if (far < closest) return false;
    if (far > 80) return true;
    const view = player.getViewDirection();
    const level = Math.hypot(view.x, view.z);
    return level > 0.3 && (view.x * dx + view.z * dz) / (far * level) < -0.25;
  });
}

// Things a new wall never swallows: they can hold someone's belongings, or words.
const KEEP = /frame|bed$|lectern|jukebox|sign|shelf|pot$|campfire|spawner/;
function mayVanish(block) {
  return !KEEP.test(block.typeId) && !block.getComponent("minecraft:inventory");
}

/** Rearranges the cell at (x, z), if it can be done unseen. @returns {number} blocks changed */
function shiftAt(dimension, x, z, closest) {
  const { i, j } = cellAt(seed(), x, z);
  if (!canShift(seed(), i, j) || !unobserved(dimension, x, z, closest)) return 0;
  if (turns.size >= MOST_SHIFTED && !turns.has(`${i},${j}`)) return 0;
  // Every block involved has to be there already, or the pieces would not meet.
  const ready = [-7, 7].every((a) => [-7, 7].every((b) => {
    const at = { x: x + a, y: FLOOR, z: z + b };
    return built.has(`${at.x >> 4},${at.z >> 4}`) && dimension.isChunkLoaded(at);
  }));
  if (!ready) return 0;
  let moved = 0;
  for (const { key, ...at } of shiftCell(seed(), x, z)) {
    const there = dimension.getBlock(at);
    if (!there) continue;
    if (there.typeId !== "minecraft:air" && !there.typeId.startsWith("backrooms:")) {
      if (!key.startsWith("wall") || !mayVanish(there)) continue; // a player's: only a wall can take it
      undisturb(at);
    }
    dimension.setBlockPermutation(at, block(key));
    moved++;
  }
  world.setDynamicProperty("backrooms:shifts", JSON.stringify([...turns]));
  return moved;
}

/** @returns {{moved: number, far: number}} blocks changed, and how far away */
function shiftBehind(player, tries) {
  const { dimension, location } = player;
  const view = player.getViewDirection();
  for (let n = 0; n < tries; n++) {
    const angle = Math.atan2(-view.z, -view.x) + (Math.random() - 0.5) * 2.4;
    const reach = 16 + Math.random() * 22;
    const { x, z } = cellCentre(seed(), Math.floor(location.x + Math.cos(angle) * reach), Math.floor(location.z + Math.sin(angle) * reach));
    const moved = shiftAt(dimension, x, z);
    if (moved) return { moved, far: Math.round(Math.hypot(x - location.x, z - location.z)) };
  }
  return { moved: 0, far: 0 };
}

function peripheralShift(player, area) {
  if (system.currentTick < (nextShift.get(player.id) ?? 0)) return;
  // Blackout Zones shift constantly, and pillar halls often. Elsewhere it takes its time.
  const pace = area === "dark" ? 50 : area === "pillars" ? 80 : 160;
  nextShift.set(player.id, system.currentTick + pace + Math.floor(Math.random() * pace));
  shiftBehind(player, 3);
}

// ---------- leaving things behind ----------
// The level does not like being changed. Leave blocks somewhere, and that is where it changes back. No sound, no
// warning: turn your back and the way in moves; go away for a moment, and there is nothing to come back to.
const MOST_DISTURBED = 200; // places remembered, oldest forgotten first
const rested = new Map(); // cell -> when it may move again
const nextSteps = new Map(); // player id -> when they next hear someone who is not there
const AWAY = 24; // blocks: far enough for a whole place to go

const saveDisturbed = () => world.setDynamicProperty("backrooms:disturbed", JSON.stringify([...disturbed]));
const isPlaced = ({ y }) => y > FLOOR && y < CEILING;

world.afterEvents.playerPlaceBlock.subscribe(({ player, block: { location, dimension } }) => {
  if (dimension.id !== DIMENSION || !isPlaced(location)) return;
  const { x, z } = cellCentre(seed(), location.x, location.z);
  const { i, j } = cellAt(seed(), x, z);
  const key = `${i},${j}`;
  const count = (disturbed.get(key)?.count ?? 0) + 1;
  disturbed.delete(key); // so that it goes to the end: newest last
  disturbed.set(key, { x, z, count });
  if (disturbed.size > MOST_DISTURBED) disturbed.delete(disturbed.keys().next().value);
  saveDisturbed();
});

/** One thing fewer in the cell at this position. */
function undisturb({ x, z }) {
  const { i, j } = cellAt(seed(), x, z);
  const place = disturbed.get(`${i},${j}`);
  if (!place) return;
  if (--place.count <= 0) disturbed.delete(`${i},${j}`);
  saveDisturbed();
}

world.afterEvents.playerBreakBlock.subscribe(({ block: { location, dimension }, brokenBlockPermutation }) => {
  if (dimension.id !== DIMENSION || !isPlaced(location) || brokenBlockPermutation.type.id.startsWith("backrooms:")) return;
  undisturb(location);
});

/** People alone in here start hearing things. Unhurried steps, somewhere near, and nobody. Every four to twelve minutes. */
function phantomSteps(player) {
  const due = nextSteps.get(player.id);
  if (due !== undefined && system.currentTick < due) return;
  nextSteps.set(player.id, system.currentTick + 4800 + Math.floor(Math.random() * 9600));
  if (due === undefined) return; // not on arrival
  const angle = Math.random() * Math.PI * 2;
  const { x, y, z } = player.location;
  player.playSound("backrooms.steps", { location: { x: x + Math.cos(angle) * 13, y, z: z + Math.sin(angle) * 13 }, pitch: 0.9 + Math.random() * 0.15 });
}

/** Takes away everything players left in one cell. What holds their things, or their words, stays behind. */
function clearAway(dimension, key, place) {
  if (place.bare || !unobserved(dimension, place.x, place.z, AWAY)) return false;
  if (![-9, 9].every((a) => [-9, 9].every((b) => dimension.isChunkLoaded({ x: place.x + a, y: FLOOR, z: place.z + b })))) return false;
  let left = 0;
  let gone = 0;
  for (let x = place.x - 9; x <= place.x + 9; x++) {
    for (let z = place.z - 9; z <= place.z + 9; z++) {
      const { i, j } = cellAt(seed(), x, z);
      if (`${i},${j}` !== key) continue;
      for (let y = FLOOR + 1; y < CEILING; y++) {
        const there = dimension.getBlock({ x, y, z });
        if (!there || there.typeId === "minecraft:air" || there.typeId.startsWith("backrooms:")) continue;
        if (!mayVanish(there)) {
          left++;
          continue;
        }
        const was = keyAt(seed(), x, y, z);
        dimension.setBlockPermutation({ x, y, z }, block(/^(almond_bottle|crate)/.test(was) ? "air" : was)); // those were taken
        gone++;
      }
    }
  }
  // With only a chest or a sign left there is nothing more to take. More blocks here will count anew.
  if (left) Object.assign(place, { count: left, bare: true });
  else disturbed.delete(key);
  saveDisturbed();
  return gone > 0;
}

/** Checked twice a second, not every few: a place with someone's things in it goes at the first chance. */
function shiftDisturbed(player) {
  if (system.currentTick % 10 || !disturbed.size) return;
  const { dimension, location } = player;
  // First what can go entirely, all of it together: nobody should come back to half of it.
  let gone = 0;
  for (const [key, place] of [...disturbed]) {
    if (gone < 6 && Math.hypot(place.x - location.x, place.z - location.z) < 60 && clearAway(dimension, key, place)) gone++;
  }
  if (gone) return;
  for (const [key, place] of disturbed) {
    if (Math.hypot(place.x - location.x, place.z - location.z) > 60) continue;
    if (system.currentTick < (rested.get(key) ?? 0)) continue;
    let moved = 0;
    // A room's east and south doorways belong to the cells beyond them.
    for (const [dx, dz] of [[0, 0], [6, 0], [0, 6]]) {
      const { x, z } = cellCentre(seed(), place.x + dx, place.z + dz);
      // A few turns if need be: one can land exactly where it started.
      for (let n = 0, now = 0; n < 4 && now < 6; n++) moved += now = shiftAt(dimension, x, z, 11);
    }
    if (!moved) continue;
    rested.set(key, system.currentTick + 300 + Math.floor(Math.random() * 300));
    return; // one place at a time
  }
}

function shiftNow(player) {
  if (player.dimension.id !== DIMENSION) return player.sendMessage("Only works in Level 0.");
  const { moved, far } = shiftBehind(player, 60);
  player.sendMessage(moved ? `Shifted: ${moved} blocks changed, about ${far} blocks behind you.`
    : "Nothing behind you can shift right now. Arches, holes, open floors and the Manila Room are stable.");
}

// ---------- no uninvited mobs ----------
// Dark, solid and endless: to the game this is a perfect cave, above the ceiling most of all. There
// is no way to forbid spawning in one dimension, so vanilla mobs are taken away as they appear.
const INVITED = "backrooms:invited";
/** @type {Map<string, number>} */
const hatching = new Map(); // player id -> when they last used a spawn egg

/** Vanilla creatures only: never items, arrows, or anything this addon adds. */
function isVanillaMob(entity) {
  return entity.typeId.startsWith("minecraft:") && (entity.matches({ families: ["mob"] }) || entity.matches({ families: ["monster"] }));
}

world.afterEvents.entitySpawn.subscribe(({ entity, cause }) => {
  if (cause !== EntityInitializationCause.Spawned || !entity.isValid || entity.dimension.id !== DIMENSION || !isVanillaMob(entity)) return;
  // Being close to a player is no proof that somebody put it there: an enderman once got in that way. So it takes a spawn egg,
  // used just now by somebody close by, a name, or appearing right on top of someone, which is what /summon does.
  const close = (maxDistance) => entity.dimension.getPlayers({ location: entity.location, maxDistance });
  const byHand = entity.nameTag || close(2).length || close(14).some((p) => system.currentTick - (hatching.get(p.id) ?? -Infinity) <= 10);
  if (byHand) entity.addTag(INVITED);
  else entity.remove();
});

/** Monsters from before this existed, or that slipped through. Named ones are somebody's. */
function sweep() {
  for (const entity of world.getDimension(DIMENSION).getEntities({ families: ["monster"], excludeTags: [INVITED] })) {
    if (isVanillaMob(entity) && !entity.nameTag) entity.remove();
  }
}

// ---------- the Manila Room ----------
/** Opens or closes one door, both halves of it. */
function swing(dimension, { x, y, z }, half) {
  const low = half.getState("backrooms:top") ? y - 1 : y;
  const opening = !half.getState("backrooms:open");
  for (const at of [{ x, y: low, z }, { x, y: low + 1, z }]) {
    const there = dimension.getBlock(at);
    if (there?.typeId === "backrooms:door") dimension.setBlockPermutation(at, there.permutation.withState("backrooms:open", opening));
  }
  dimension.playSound(opening ? "random.door_open" : "random.door_close", { x: x + 0.5, y: low + 1, z: z + 0.5 }, { pitch: 0.85 });
}

// The "before" event hears every click. The "after" one only hears clicks the game itself has a use for.
world.beforeEvents.playerInteractWithBlock.subscribe((event) => {
  const { player, block: { typeId, location, dimension, permutation }, isFirstEvent } = event;
  if (event.itemStack?.typeId.endsWith("_spawn_egg")) hatching.set(player.id, system.currentTick);
  if (!["backrooms:door", "backrooms:table", "backrooms:almond_bottle", "backrooms:crate"].includes(typeId)) {
    if (isFirstEvent && typeId.startsWith("backrooms:")) system.run(() => press(player)); // pointing a flashlight at a wall
    return;
  }
  busy(player);
  event.cancel = true; // so nothing in hand is placed or used instead
  if (isFirstEvent) system.run(() => (typeId === "backrooms:door" ? swing(dimension, location, permutation) : typeId === "backrooms:table" ? readDesk(player) : take(player, location)));
});

/** A knock from somewhere behind you, never in view. */
function distantNoise(player) {
  if (system.currentTick < (nextNoise.get(player.id) ?? 0)) return;
  nextNoise.set(player.id, system.currentTick + 1200 + Math.floor(Math.random() * 2400));
  const view = player.getViewDirection();
  const angle = Math.atan2(-view.z, -view.x) + (Math.random() - 0.5);
  const { x, y, z } = player.location;
  player.playSound("backrooms.thud", {
    location: { x: x + Math.cos(angle) * 22, y, z: z + Math.sin(angle) * 22 },
    pitch: 0.8 + Math.random() * 0.3,
  });
}

/** One nearby working light stutters, then recovers. */
const FLICKER = 0.00026; // each tick, for each player: about once every four minutes
async function flicker(player) {
  const { dimension, location } = player;
  const spot = cellCentre(seed(), Math.floor(location.x + (Math.random() - 0.5) * 24), Math.floor(location.z + (Math.random() - 0.5) * 24));
  const column = columnAt(seed(), spot.x, spot.z);
  if (column.light !== "on" || column.half !== 0 || column.manila) return; // the Manila Room never changes
  const key = `${spot.x},${spot.z}`;
  if (flickering.has(key)) return;
  flickering.add(key);
  const set = (on) => {
    for (const half of [0, 1]) {
      const at = { x: spot.x + half, y: CEILING, z: spot.z };
      if (dimension.getBlock(at)?.typeId.startsWith("backrooms:light")) {
        dimension.setBlockPermutation(at, block(on ? lampKey({ ...column, half }) : `light_panel|tint=off,half=${half}`));
      }
    }
  };
  try {
    dimension.playSound("backrooms.tick", { x: spot.x + 1, y: CEILING, z: spot.z + 0.5 });
    const stutters = 2 + Math.floor(Math.random() * 3);
    for (let n = 0; n < stutters; n++) {
      set(false);
      await system.waitTicks(2 + Math.floor(Math.random() * 6));
      set(true);
      await system.waitTicks(2 + Math.floor(Math.random() * 8));
    }
  } catch {
    // The chunk unloaded mid-flicker: that light simply stays as it was.
  } finally {
    flickering.delete(key);
  }
}

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  for (const map of [hums, pianos, quiet, nextNoise, nextShift, looks, falling, greeted, dreaming, nextSteps, homesick, steps]) map.delete(playerId);
  dropLight(playerId);
});

// ---------- locator bar ----------
// It would point straight at your friends. /hud cannot hide it, so while two or more people are in here, the world
// stops putting players on it. That goes for everyone in the world, so it is given back as soon as it can be.
const BAR_HIDDEN = "backrooms:bar_hidden"; // kept with the world, so that closing it in here cannot leave the bar off
let barFailed = false;
function locatorBar(inside) {
  const hide = inside >= 2;
  if (barFailed || hide === Boolean(world.getDynamicProperty(BAR_HIDDEN))) return;
  try {
    world.getDimension("minecraft:overworld").runCommand(`gamerule playerwaypoints ${hide ? "off" : "everyone"}`);
    world.setDynamicProperty(BAR_HIDDEN, hide || undefined);
  } catch (error) {
    barFailed = true; // once is enough: it would fail again every tick
    console.error(`[Backrooms] locator bar: ${error}`);
  }
}

// ---------- main loop ----------
let lastError = "";
system.runInterval(() => {
  if (unsaved.size && system.currentTick % 20 === 0) saveExplored();
  if (system.currentTick % 40 === 0 && hums.size) {
    try {
      sweep();
    } catch (error) {
      if (String(error) !== lastError) console.error(`[Backrooms] ${(lastError = String(error))}`);
    }
  }
  const players = world.getAllPlayers();
  locatorBar(players.filter((player) => player.dimension.id.startsWith("backrooms:") || travelling.has(player.id)).length);
  for (const player of players) {
    try {
      greet(player);
      const inside = player.dimension.id === DIMENSION;
      if (inside !== hums.has(player.id)) (inside ? startAtmosphere : stopAtmosphere)(player);
      if (!inside) {
        shine(player);
        ungroup(player);
        removeLook(player);
        if (player.dimension.id === "minecraft:overworld") stumble(player);
        continue;
      }
      buildAround(player);
      wayOut(player); // before anything takes them for stuck in a wall
      unstick(player);
      watchThings(player);
      pits(player);
      const area = areaAt(seed(), Math.floor(player.location.x), Math.floor(player.location.z));
      soundscape(player, area);
      shine(player, area === "dark" && !dreaming.has(player.id));
      radio(player, area);
      if (area !== "dark") dust(player);
      if (area !== "manila" && !dreaming.has(player.id)) distantNoise(player);
      peripheralShift(player, area);
      shiftDisturbed(player);
      if (!dreaming.has(player.id)) phantomSteps(player);
      if (Math.random() < FLICKER) flicker(player);
      applyLook(player, isShining(player) ? "beam" : area); // last: if it ever fails, everything above still ran
    } catch (error) {
      if (String(error) !== lastError) console.error(`[Backrooms] ${(lastError = String(error))}`);
    }
  }
  try {
    showBeams(players);
  } catch (error) {
    if (String(error) !== lastError) console.error(`[Backrooms] ${(lastError = String(error))}`);
  }
}, 1);
