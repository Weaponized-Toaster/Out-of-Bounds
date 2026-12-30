// The flashlight: use it to switch it on or off, sneak and use it to change the batteries.
// Nothing in the world gives off its light: Bedrock has no spotlights. The beam itself is drawn in beams.js, for its owner and
// everyone else alike, and lights nothing. So here, whoever holds it also gets a little light of their own to see by.
import { EquipmentSlot, GameMode, system, world } from "@minecraft/server";
import { getPlayerLighting } from "@minecraft/server-graphics";

const FLASHLIGHT = "backrooms:flashlight";
const BATTERIES = "backrooms:batteries";
const LOADED = "backrooms:loaded"; // on the item. Without it, there have never been batteries in it: it was crafted
const STEP = 100; // ticks of light for each point of the item's durability: 120 points, so ten minutes
const LOW = 6; // points left when it starts to falter: the last half minute
const GLOW = 0.03; // how well they can make out the dark around them, in the Overworld, where 0.02 is usual

const shining = new Set(); // ids of players who have it switched on
const pressed = new Map(); // player id -> when they last pressed the button: holding it down is still one press
const used = new Map(); // player id -> ticks of light since the last point
const faltering = new Map(); // player id -> dark until this tick
const lit = new Set(); // ids of players whose light is out there right now
/** @type {Map<string, {biome: any, lighting: any}>} */
const eyes = new Map(); // player id -> what we changed outside Level 0
const gloomy = new Set(); // ids of players somewhere dark, outside Level 0

/** The flashlight in someone's hand, either one. */
function inHand(player) {
  const hands = /** @type {import("@minecraft/server").EntityEquippableComponent | undefined} */ (player.getComponent("minecraft:equippable"));
  for (const slot of [EquipmentSlot.Mainhand, EquipmentSlot.Offhand]) {
    const item = hands?.getEquipment(slot);
    if (item?.typeId === FLASHLIGHT) return { item, put: () => hands?.setEquipment(slot, item) };
  }
  return undefined;
}

const chargeOf = (item) => /** @type {import("@minecraft/server").ItemDurabilityComponent} */ (item.getComponent("minecraft:durability"));
const isEmpty = (item) => !item.getDynamicProperty(LOADED) || chargeOf(item).damage >= chargeOf(item).maxDurability;

/** Puts batteries in, with this share of their charge left. */
export function load(item, share = 1) {
  const charge = chargeOf(item);
  charge.damage = Math.round(charge.maxDurability * (1 - share));
  item.setDynamicProperty(LOADED, true);
}

const click = (player, pitch) => player.dimension.playSound("random.click", player.location, { pitch, volume: 0.5 });

/** Something else took this press, such as a door. */
export function busy(player) {
  pressed.set(player.id, system.currentTick);
}

/** The button, or with sneak, the batteries. */
export function press(player) {
  const last = pressed.get(player.id) ?? -100;
  busy(player);
  if (system.currentTick - last < 6) return;
  const held = inHand(player);
  if (!held) return;
  if (player.isSneaking) return reload(player, held);
  click(player, shining.has(player.id) ? 1.3 : 1.6);
  if (shining.delete(player.id)) return;
  if (isEmpty(held.item) && player.getGameMode() !== GameMode.Creative) {
    return player.onScreenDisplay.setActionBar(batterySlot(player) ? "No power. Sneak and use to put in batteries" : "No power. It needs batteries");
  }
  shining.add(player.id);
}

const bagOf = (player) => /** @type {import("@minecraft/server").EntityInventoryComponent | undefined} */ (player.getComponent("minecraft:inventory"))?.container;

/** Which slot has batteries in it, counted from 1. 0 is none. */
function batterySlot(player) {
  const bag = bagOf(player);
  for (let n = 0; n < (bag?.size ?? 0); n++) if (bag?.getItem(n)?.typeId === BATTERIES) return n + 1;
  return 0;
}

function reload(player, { item, put }) {
  if (!isEmpty(item) && chargeOf(item).damage === 0) return player.onScreenDisplay.setActionBar("These batteries are still full");
  const slot = batterySlot(player) - 1;
  const bag = bagOf(player);
  const batteries = bag?.getItem(slot < 0 ? 0 : slot);
  if (slot < 0 || !bag || !batteries) return player.onScreenDisplay.setActionBar("You have no batteries");
  if (batteries.amount > 1) {
    batteries.amount--;
    bag.setItem(slot, batteries);
  } else bag.setItem(slot, undefined);
  load(item);
  put();
  used.delete(player.id);
  click(player, 0.7);
  system.runTimeout(() => player.isValid && click(player, 1), 5);
  player.onScreenDisplay.setActionBar("Batteries changed");
}

/** Is their flashlight on, and giving light? */
export const isShining = (player) => lit.has(player.id);

/**
 * Everything a flashlight does while it is on. Called every tick, for everyone.
 * @param {boolean} [dark] whether it is dark where they are. Left out, it is measured.
 */
export function shine(player, dark) {
  const held = shining.has(player.id) ? inHand(player) : undefined; // put away, it stays switched on, but uses nothing
  const dead = held !== undefined && player.getGameMode() !== GameMode.Creative && drain(player, held);
  const on = held !== undefined && !dead && (dark ?? isGloomy(player)) && system.currentTick >= (faltering.get(player.id) ?? 0);
  if (on) lit.add(player.id);
  else lit.delete(player.id);
  if (on && player.dimension.id === "minecraft:overworld") glow(player);
  else unlight(player.id);
}

/** Too dark to see well. A little slower to say that it no longer is, so that the beam does not come and go. */
function isGloomy(player) {
  if (system.currentTick % 5 === 0) {
    const { x, y, z } = player.getHeadLocation();
    let level = 15;
    try {
      level = player.dimension.getLightLevel({ x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) });
    } catch {
      // not loaded, or outside the world
    }
    if (level <= 5) gloomy.add(player.id);
    else if (level >= 9) gloomy.delete(player.id);
  }
  return gloomy.has(player.id);
}

/** A little light to see by. In Level 0, main.js takes care of it. */
function glow(player) {
  if (eyes.has(player.id) && system.currentTick % 10) return;
  const biome = player.dimension.getBiome(player.location);
  if (eyes.get(player.id)?.biome.id === biome.id) return;
  unlight(player.id);
  const lighting = getPlayerLighting(biome, player);
  lighting.setAmbientIlluminance(GLOW);
  eyes.set(player.id, { biome, lighting });
}

function unlight(id) {
  const changed = eyes.get(id);
  if (!changed) return;
  eyes.delete(id);
  try {
    changed.lighting.resetAmbientIlluminance();
  } catch {
    // they have left the game, and it went with them
  }
}

/** @returns {boolean} whether that was the last of it */
function drain(player, { item, put }) {
  const charge = chargeOf(item);
  const ticks = (used.get(player.id) ?? 0) + 1;
  used.set(player.id, ticks % STEP);
  if (ticks >= STEP) {
    charge.damage = Math.min(charge.damage + 1, charge.maxDurability);
    put();
  }
  if (isEmpty(item)) {
    shining.delete(player.id);
    click(player, 0.6);
    player.onScreenDisplay.setActionBar("The batteries are dead");
    return true;
  }
  if (charge.maxDurability - charge.damage <= LOW && Math.random() < 0.02) faltering.set(player.id, system.currentTick + 3 + Math.floor(Math.random() * 6));
  return false;
}

/** When someone leaves the game. */
export function dropLight(id) {
  unlight(id);
  for (const map of [shining, faltering, pressed, used, lit, gloomy]) map.delete(id);
}

world.afterEvents.itemUse.subscribe(({ source, itemStack }) => {
  if (itemStack.typeId === FLASHLIGHT) press(source);
});
