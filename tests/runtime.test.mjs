// Runs the real main.js against a tiny fake of the game: enter, walk, leave.
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
const src = `
let tick=0; const jobs=[], loops=[]; export const h={}; export const errors=[];
const sig=(n)=>({subscribe:(f)=>{h[n]=f}});
export class MolangVariableMap{constructor(){this.v={}} setFloat(k,v){if(!Number.isFinite(v))throw new Error(k+" "+v);this.v[k]=v}}
export class BlockVolume{constructor(a,b){this.a=a;this.b=b}}
export const BlockPermutation={resolve:(t,s)=>{const p={typeId:t,s,getState:(k)=>s?.[k],getComponent:()=>undefined,withState:(k,v)=>BlockPermutation.resolve(t,{...s,[k]:v})};p.permutation=p;return p}};
export const CameraShakeType={Rotational:"r"},CommandPermissionLevel={Any:0,Admin:2},CustomCommandParamType={Enum:"Enum",Boolean:"Boolean",Integer:"Integer",Float:"Float"},GraphicsMode={Deferred:"Deferred",Fancy:"Fancy"},ItemStack=class{constructor(t){this.typeId=t;this.amount=1;this.maxAmount=t.endsWith("flashlight")?1:16;this.charge={damage:9,maxDurability:120}} getComponent(){return this.charge} setDynamicProperty(k,v){this[k]=v} setLore(l){this.lore=l}},GameMode={Survival:"Survival",Adventure:"Adventure",Creative:"Creative",Spectator:"Spectator"},CustomCommandStatus={Success:0,Failure:1},EasingType={InOutSine:"InOutSine"},EquipmentSlot={Mainhand:"Mainhand",Offhand:"Offhand"},HudVisibility={Hide:0,Reset:1},InputPermissionCategory={Camera:1,Movement:2},EntityDamageCause={suffocation:"suffocation",fall:"fall",entityAttack:"entityAttack",projectile:"projectile"},EntityInitializationCause={Spawned:"Spawned",Born:"Born"};
export class Mob{constructor(d,typeId,x,families,o={}){Object.assign(this,{dimension:d,typeId,location:{x,y:71,z:0},families,tags:[],nameTag:"",isValid:true},o);d.mobs.push(this)}
 matches(o){return !o.families||o.families.every((f)=>this.families.includes(f))} addTag(t){this.tags.push(t)} remove(){this.isValid=false;this.dimension.mobs.splice(this.dimension.mobs.indexOf(this),1)}}
export const ran=[]; export class Dim{runCommand(c){ran.push(c);return {successCount:1}} mobs=[]; heightRange={min:-64,max:320}; slivers=[]; spawnParticle(id,l){this.slivers.push([id,l])} items=[]; spawnItem(i,l){this.items.push([i.typeId,l])}
 getBlockFromRay(o,v,{maxDistance}){for(let t=0;t<maxDistance;t+=.05){const l={x:Math.floor(o.x+v.x*t),y:Math.floor(o.y+v.y*t),z:Math.floor(o.z+v.z*t)},b=this.getBlock(l);if(b.typeId!=="minecraft:air"&&!/skirting|thin_wall|arch|door_frame/.test(b.typeId))return{block:{...b,location:l},face:Math.abs(v.x)>.7?(v.x>0?"West":"East"):Math.abs(v.y)>.7?(v.y>0?"Down":"Up"):v.z>0?"North":"South",faceLocation:{x:.5,y:.5,z:.5}}}}
 getEntities(o){const w=o.volume,l=o.location;return this.mobs.filter((m)=>(!w||(m.location.x>=l.x&&m.location.x<=l.x+w.x+1&&m.location.z>=l.z&&m.location.z<=l.z+w.z+1))&&m.matches(o)&&!o.excludeTags?.some((t)=>m.tags.includes(t)))}
 getPlayers(o){return players.filter((p)=>p.dimension===this&&Math.hypot(p.location.x-o.location.x,p.location.y-o.location.y,p.location.z-o.location.z)<=o.maxDistance)}
 constructor(id){this.id=id;this.m=new Map()} isChunkLoaded(){return true}
 k(p){return p.x+","+p.y+","+p.z} getBlock(p){const b=this.m.get(this.k(p))??{typeId:"minecraft:air"},k=this.k(p),d=this;return b.typeId.startsWith("backrooms:")?Object.assign(Object.create(b),{typeId:b.typeId,permutation:b,setPermutation:(n)=>{d.log.push([k,b.typeId,n.typeId]);d.m.set(k,n)}}):b}
 log=[]; setBlockPermutation(p,b){this.log.push([this.k(p),this.getBlock(p).typeId,b.typeId]);this.m.set(this.k(p),b)} noises=[]; playSound(n){this.noises.push(n)} getBiome(){return {id:"test:biome"}} models=0; spawnEntity(){this.models++;const e={isValid:true,teleport(){},setProperty:(k,v)=>{if(k==="backrooms:shape")(this.shapes??=new Set()).add(v)},remove:()=>{e.isValid=false;this.models--}};return e} getTopmostBlock(p){return {location:{...p,y:70}}}
 fillBlocks(v,b,o){const only=o?.blockFilter?.includeTypes;this.fills=(this.fills??0)+1;if(typeof b==="string")b={typeId:b};for(let x=v.a.x;x<=v.b.x;x++)for(let y=Math.max(v.a.y,56);y<=v.b.y;y++)for(let z=v.a.z;z<=v.b.z;z++){const k=x+","+y+","+z;if(!only||only.includes(this.m.get(k)?.typeId))this.m.set(k,b)}}}
const dims={}; const props={};
export class Player{constructor(){this.id="p";this.isValid=true;this.dimension=world.getDimension("minecraft:overworld");this.location={x:5,y:64,z:5};this.d={};this.fog=[];this.msgs=[];this.humming=0;
 this.locked=new Set();this.effects=new Set();this.hud=true;this.shots=[];this.fades=[];this.free=false;
 this.camera={addShake(){},fade:(f)=>this.fades.push([tick,f.fadeTime]),clear:()=>{this.free=false},setCamera:(n,o)=>{if(this.breakCamera)throw new Error('camera broke');this.free=true;this.shots.push(o)}};
 this.inputPermissions={setPermissionCategory:(c,on)=>on?this.locked.delete(c):this.locked.add(c)};this.onScreenDisplay={setTitle:(t)=>{this.title=t},setActionBar:()=>{},setHudVisibility:()=>{this.hud=false},resetHudElementsVisibility:()=>{this.hud=true}};this.fogSettings={push:(f)=>this.fog.push(f),remove:()=>{this.fog=[]}}}
 sounds={};mode="Survival";deaths=0;view={x:1,y:0,z:0};
 playSound(id){if(id==="backrooms.hum")this.humming++;const me={level:1,on:true,stop:()=>{me.on=false;if(id==="backrooms.hum")this.humming--},fade:(t,v)=>{me.level=v},setVolume:(v)=>{me.level=v}};this.sounds[id]=me;return me}
 addEffect(e){this.effects.add(e)} removeEffect(e){this.effects.delete(e)} get normal(){return !this.free&&this.hud&&!this.locked.size&&!this.effects.size}
 getGameMode(){return this.mode} kill(){this.deaths++;return true} spawnParticle(id){this.dust=(this.dust??0)+(id==="backrooms:dust")} sendMessage(m){this.msgs.push(m)}
 getViewDirection(){return this.view} getDynamicProperty(k){return this.d[k]} setDynamicProperty(k,v){this.d[k]=v}
 music=[];bag=[];isFalling=false;playMusic(n){this.music=[n]} stopMusic(){this.music=[]} getHeadLocation(){return{...this.location,y:this.location.y+1.62}}
 graphicsMode="Deferred";setPropertyOverrideForEntity(){} clearPropertyOverridesForEntity(){} getEffect(){} getComponent(n){return n==="minecraft:equippable"?{getEquipment:(s)=>s==="Mainhand"?this.held:undefined,setEquipment(){}}:n==="minecraft:inventory"?{container:{addItem:(i)=>{this.bag.push(i.typeId+":"+i.lore)}}}:undefined}
 teleport(l,o){this.location=l;this.yaw=o?.rotation?.y;if(o?.dimension)this.dimension=o.dimension}}
const areas=new Set(); export const players=[];
export const world={getDimension:(i)=>dims[i]??=new Dim(i),getAllPlayers:()=>players,getDynamicProperty:k=>props[k],setDynamicProperty:(k,v)=>{if(v===undefined)delete props[k];else props[k]=v},getDynamicPropertyIds:()=>Object.keys(props),
 getDefaultSpawnLocation:()=>({x:0,y:64,z:0}),getLootTableManager:()=>({getLootTable:(p)=>({path:p}),generateLootFromTable:(t)=>[{typeId:"loot:"+t.path},{typeId:"minecraft:diamond"}]}),tickingAreaManager:{hasTickingArea:i=>areas.has(i),removeTickingArea:i=>areas.delete(i),createTickingArea:async i=>{areas.add(i)}},areas,
 beforeEvents:{entityHurt:sig("hurt"),playerInteractWithBlock:sig("use")},afterEvents:{playerLeave:sig("leave"),playerPlaceBlock:sig("place"),playerBreakBlock:sig("break"),entitySpawn:sig("spawn"),itemCompleteUse:sig("consume"),itemUse:sig("itemUse")}};
export const system={get currentTick(){return tick},beforeEvents:{startup:sig("startup")},run:f=>jobs.push([tick+1,f]),runTimeout:(f,n)=>jobs.push([tick+n,f]),waitTicks:n=>new Promise(r=>jobs.push([tick+n,r])),runInterval:f=>loops.push(f)};
export async function advance(n){for(let i=0;i<n;i++){tick++;for(let k=jobs.length-1;k>=0;k--)if(jobs[k][0]<=tick)jobs.splice(k,1)[0][1]();loops.forEach(f=>f());await new Promise(r=>setImmediate(r))}}
`;
const gfx = `
export const looks=new Map();
const make=(kind)=>(b,p)=>new Proxy({},{get:(_,m)=>(v)=>{const k=kind+m.replace(/^(re)?set/,"");
 if(m.startsWith("reset"))looks.delete(k);else if(m.startsWith("set")&&v!==undefined)looks.set(k,v);else throw new Error("bad call "+m)}});
export const getPlayerLighting=make("L."),getPlayerColorGrading=make("G.");`;
const gfxUrl = "data:text/javascript," + encodeURIComponent(gfx);
const url = "data:text/javascript," + encodeURIComponent(src);
const uiUrl = "data:text/javascript," + encodeURIComponent(`export const shown=[]; export const answers=[];
export class ActionFormData{constructor(){this.buttons=[]} title(t){this.t=t;return this} body(b){this.b=b;return this} button(text,icon){this.buttons.push([text,icon]);return this}
 async show(p){shown.push(this);const a=answers.shift();return a===undefined?{canceled:true}:{canceled:false,selection:a<0?this.buttons.length+a:a}}}`);
registerHooks({ resolve: (s, c, next) => (s === "@minecraft/server" ? { url, shortCircuit: true } : s === "@minecraft/server-graphics" ? { url: gfxUrl, shortCircuit: true } : s === "@minecraft/server-ui" ? { url: uiUrl, shortCircuit: true } : next(s, c)) });
test("suffocate in, explore, leave", async () => {
  const errors = []; console.error = (m) => errors.push(m);
  const mc = await import("@minecraft/server");
  const { looks } = await import("@minecraft/server-graphics");
  await import("../BP/scripts/main.js");
  const commands = {}, enums = {}, dimensions = [];
  mc.h.startup({ dimensionRegistry: { registerCustomDimension: (d) => dimensions.push(d) }, customCommandRegistry: { registerCommand: (c, f) => { assert.ok(c.permissionLevel === 2 && c.cheatsRequired === true, `${c.name} is for operators with cheats`); commands[c.name] = f; }, registerEnum: (n, v) => (enums[n] = v) } });
  assert.deepEqual(dimensions, ["backrooms:level_0"]);
  const p = new mc.Player(); mc.players.push(p);
  await mc.advance(5); assert.equal(p.humming, 0);
  const hit = { hurtEntity: p, cancel: false, damageSource: { cause: "suffocation" } }; mc.h.hurt(hit); assert.ok(hit.cancel); for (const [typeId, saved] of [["backrooms:beam_light", true], ["minecraft:pig", false]]) { const e = { hurtEntity: { typeId }, cancel: false, damageSource: { cause: "suffocation" } }; mc.h.hurt(e); assert.equal(e.cancel, saved, typeId); }
  await mc.advance(80);
  assert.equal(p.dimension.id, "backrooms:level_0"); assert.equal(p.humming, 1); assert.equal(p.fog.length, 1);
  assert.equal(looks.get("L.SunIlluminance"), 0); assert.equal(looks.size, 9);
  const moods = new Set(), fogs = new Set();
  const L = await import("../BP/scripts/layout.js"), { columnAt } = L, seed = () => mc.world.getDynamicProperty("backrooms:seed");
  const solidUnder = () => { const x = Math.floor(p.location.x), z = Math.floor(p.location.z); return columnAt(seed(), x, z).hole || p.dimension.getBlock({ x, y: 64, z }).typeId !== "minecraft:air"; };
  assert.ok(solidUnder());
  const skirts = [...p.dimension.m.values()].filter((b) => b.typeId === "backrooms:skirting");
  assert.ok(skirts.every((b) => Object.entries(b.s).every(([k, v]) => v === true || k.endsWith("socket"))), "only true states");
  assert.ok(skirts.length > (L.areaAt(seed(), Math.floor(p.location.x), Math.floor(p.location.z)) === "open" ? 0 : 50), `${skirts.length} skirting boards`); // an open hall has few
  // A chunk left by an older version must be cleared and rebuilt, and nobody left inside a wall.
  const d = p.dimension, far = { x: 40 * 16, z: 40 * 16 };
  d.m.set(`${far.x},63,${far.z}`, { typeId: "backrooms:carpet_damp" }); d.m.set(`${far.x + 3},66,${far.z + 3}`, { typeId: "stale" });
  const home = p.location;
  p.location = { x: far.x + 8.5, y: 65, z: far.z + 8.5 }; await mc.advance(12);
  assert.notEqual(d.m.get(`${far.x + 3},66,${far.z + 3}`)?.typeId, "stale");
  // A chunk from this layout, older decoration: our loose tiles go, a player's chest stays.
  const near = 60 * 16, // well away from anything built above
    mark = { typeId: "backrooms:subfloor", permutation: { getState: () => 1 } };
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) d.m.set(`${near + x},63,${far.z + z}`, mark);
  let spot, row; // an open column inside this chunk: a wall can run along a whole row
  for (let n = 0; n < 256 && !spot; n++) if (columnAt(mc.world.getDynamicProperty("backrooms:seed"), near + (n >> 4), far.z + (n % 16)).shape === "air" && !columnAt(seed(), near + (n >> 4), far.z + (n % 16)).manila) [spot, row] = [near + (n >> 4), far.z + (n % 16)];
  assert.equal(d.m.get(`${spot},64,${row}`), undefined, "not built yet");
  d.m.set(`${spot},66,${row}`, { typeId: "minecraft:chest" }); d.m.set(`${spot},67,${row}`, { typeId: "backrooms:debris" });
  p.location = { x: near + 8.5, y: 65, z: far.z + 8.5 }; await mc.advance(12);
  assert.equal(d.m.get(`${spot},66,${row}`).typeId, "minecraft:chest"); assert.equal(d.m.get(`${spot},67,${row}`).typeId, "minecraft:air");
  let wall; for (let x = far.x; !wall; x++) if (columnAt(mc.world.getDynamicProperty("backrooms:seed"), x, far.z + 5).shape === "wall") wall = { x: x + 0.5, y: 65, z: far.z + 5.5 };
  p.location = wall; await mc.advance(24); assert.notDeepEqual(p.location, wall, "moved out of the wall");
  p.location = home; await mc.advance(12);
  let worst = 0, before = d.fills;
  for (let n = 0; n < 1500; n++) { p.location = { ...p.location, x: p.location.x + 0.28 }; while (L.columnAt(seed(), Math.floor(p.location.x), Math.floor(p.location.z)).thin) p.location.x++; await mc.advance(1); assert.ok(solidUnder(), "outran the builder"); worst = Math.max(worst, d.fills - before); before = d.fills; moods.add(looks.get("L.AmbientIlluminance")); fogs.add(p.fog.join()); assert.equal(p.fog.length, 1); }
  assert.ok(worst <= 320 && p.dust > 20, `fills ${worst}, dust ${p.dust}`);
  assert.ok(moods.size > 10, "mood should drift gradually"); assert.ok([...moods].every((v) => v >= 0 && v <= 0.2));
  assert.equal(p.deaths, 0);

  // Every area can be visited by name, and sounds the way it should.
  const go = async (area) => { commands["backrooms:goto"]({ sourceEntity: p }, area); await mc.advance(90); return areaHere(); };
  const areaHere = () => L.areaAt(seed(), Math.floor(p.location.x), Math.floor(p.location.z));
  assert.deepEqual(enums["backrooms:area"], L.AREAS);
  for (const area of L.AREAS) {
    const there = await go(area);
    if (!["arches", "manila", "holes", "exit", "almond_water", "crate"].includes(area)) assert.equal(there, area === "blackout" ? "dark" : area);
    assert.ok(solidUnder() && typeof p.yaw === "number"); assert.equal(p.sounds["backrooms.hum"].level, areaHere() === "dark" ? 0 : areaHere() === "manila" ? 0 : L.findArea(seed(), "exit", Math.floor(p.location.x), Math.floor(p.location.z), (v) => Math.hypot(v.x - p.location.x, v.z - p.location.z) < 23) ? p.sounds["backrooms.hum"].level : 1, area);
  }
  // Plain goto comes back to the same closest place. With true, it is always somewhere nobody has been, and the world remembers.
  const blackout = async (fresh) => { const before = new Set(p.dimension.m.keys()); commands["backrooms:goto"]({ sourceEntity: p }, "blackout", fresh); await mc.advance(90); const { x, z } = p.location; return { x, z, fresh: !before.has(`${Math.floor(x)},64,${Math.floor(z)}`) }; };
  const one = await blackout(), again = await blackout(false); assert.deepEqual([again.x, again.z, again.fresh], [one.x, one.z, false]);
  for (let n = 0; n < 3; n++) { const next = await blackout(true); assert.ok(next.fresh, "somewhere new"); assert.equal(areaHere(), "dark"); }
  await mc.advance(20); { const [cx, cz] = [p.location.x, p.location.z].map((v) => Math.floor(v / 16)), rows = mc.world.getDynamicProperty(`backrooms:explored:${cx >> 5},${cz >> 5}`).split(","); assert.ok(rows.length === 32 && (parseInt(rows[cz & 31], 36) >>> (cx & 31)) & 1, "saved"); }
  await go("manila");
  // Manila Room: doors start closed, and open and close when clicked. The radio is faint outside, clear inside.
  const outside = p.location, doors = [...p.dimension.m].filter(([, b]) => b.typeId === "backrooms:door").filter(([k]) => { const [x, , z] = k.split(","); return Math.hypot(x - outside.x, z - outside.z) < 18; }); assert.equal(doors.length, 8);
  assert.ok(doors.every(([, b]) => !b.s["backrooms:open"])); assert.equal(p.sounds["backrooms.piano"].level, 0.3); assert.ok([...p.dimension.m.values()].some((b) => b.typeId === "backrooms:radio"));
  const click = async (x, y, z, isFirstEvent = true) => { const b = p.dimension.getBlock({ x, y, z }), e = { player: p, block: { typeId: b.typeId, permutation: b, location: { x, y, z }, dimension: p.dimension }, isFirstEvent, cancel: false }; mc.h.use(e); await mc.advance(1); return e.cancel; };
  const [dx, , dz] = doors.map(([k]) => k.split(",").map(Number)).filter(([, , z]) => z < outside.z).sort((a, b) => b[2] - a[2])[0], isOpen = () => [65, 66].map((y) => p.dimension.getBlock({ x: dx, y, z: dz }).s["backrooms:open"] ?? false);
  assert.ok(await click(dx, 66, dz)); assert.deepEqual(isOpen(), [true, true]); assert.ok(await click(dx, 66, dz, false)); assert.deepEqual(isOpen(), [true, true], "holding the button is one click");
  assert.ok(await click(dx, 65, dz)); assert.deepEqual(isOpen(), [false, false]); assert.deepEqual(p.dimension.noises.filter((n) => /door/.test(n)), ["random.door_open", "random.door_close"]);
  assert.equal([...p.dimension.m.values()].filter((b) => b.s?.["backrooms:open"]).length, 0); assert.ok(!(await click(Math.floor(outside.x), 64, Math.floor(outside.z))), "other blocks are left alone");
  p.location = { ...outside, z: outside.z - 5 }; await mc.advance(3);
  assert.equal(areaHere(), "manila"); assert.equal(p.sounds["backrooms.hum"].level, 0); assert.equal(p.sounds["backrooms.piano"].level, 1);
  const table = [...p.dimension.m].find(([, b]) => b.typeId === "backrooms:table")[0].split(",").map(Number); {
    const { FOLDERS } = await import("../BP/scripts/papers.js"), { shown, answers } = await import("@minecraft/server-ui"), random = Math.random;
    const visit = async (...clicks) => { shown.length = 0; answers.push(...clicks); await click(...table); await mc.advance(12); assert.equal(answers.length, 0); return shown.map((f) => f.b); };
    try {
      Math.random = () => 0.9; // nothing written underneath
      for (const [n, { papers }] of FOLDERS.entries()) { const pages = await visit(n, 0, ...papers.slice(1).map(() => 0), -1, -1); // every paper in turn, back to the folder, back to the desk
        assert.equal(pages.length, papers.length + 4); papers.forEach(([heading, text], k) => assert.ok(shown[2 + k].t.endsWith(heading) && pages[2 + k].includes(text) && pages[2 + k].includes("- unknown") === (n === 4), heading)); assert.ok(shown.every((f) => /^backrooms_(desk|folder|paper|note):/.test(f.t) && f.buttons.every(([, icon]) => existsSync(new URL(`../RP/${icon}.png`, import.meta.url))))); }
      await visit(); await visit(); assert.equal(shown.length, 1, "closing it leaves the desk free");
      const rare = /fill in those holes/; assert.equal(FOLDERS[4].papers.length, 11); assert.doesNotMatch(JSON.stringify(FOLDERS), rare);
      Math.random = () => 0.004; assert.match((await visit(4, 0))[2], rare); assert.doesNotMatch((await visit(0, 0))[2], rare); Math.random = () => 0.006; assert.doesNotMatch((await visit(4, 0))[2], rare);
    } finally { Math.random = random; } assert.equal(p.msgs.length, 0); }
  p.location = outside; await mc.advance(3); { const c = L.cellAt(seed(), Math.floor(outside.x), Math.floor(outside.z)); let exit = false; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) for (const e of L.exitIn(seed(), c.i + a, c.j + b)) if (Math.hypot(e.x + .5 - outside.x, e.z + .5 - outside.z) < 20) exit = true; assert.ok(p.sounds["backrooms.hum"].level === 1 || exit && p.sounds["backrooms.hum"].level === .35, "the hum is back, softer if a way out is near"); } assert.equal(p.sounds["backrooms.piano"].level, 0.3);
  { let away = 60; while (L.radioAt(seed(), Math.floor(outside.x), Math.floor(outside.z + away))) away += 35; const s = L.safeSpot(seed(), Math.floor(outside.x), Math.floor(outside.z + away)); p.location = { x: s.x + 0.5, y: 65, z: s.z + 0.5 }; } await mc.advance(30); assert.ok(!p.sounds["backrooms.piano"].on, "out of earshot");

  // Holes: safe at the edge. Fall in, and the scene plays: dark, a pause, awake against a wall, on your feet.
  await go("holes"); let hole; const at = { x: Math.floor(p.location.x), z: Math.floor(p.location.z) };
  for (let a = -30; a < 31 && !hole; a++) for (let b = -30; b < 31 && !hole; b++) if (columnAt(seed(), at.x + a, at.z + b).hole) hole = { x: at.x + a + 0.5, z: at.z + b + 0.5 };
  const edge = { x: at.x + 0.5, y: 65, z: at.z + 0.5 }, hurt = (cause) => { const e = { hurtEntity: p, cancel: false, damageSource: { cause } }; mc.h.hurt(e); return e.cancel; };
  p.location = { ...hole, y: 64.5 }; await mc.advance(2); assert.ok(p.normal && !p.sounds["backrooms.fall"]);
  for (const mode of ["Survival", "Creative"]) {
    p.mode = mode; p.shots.length = p.fades.length = 0; assert.ok(!hurt("fall"), "ordinary damage still counts");
    p.location = { ...hole, y: 62 }; await mc.advance(2); assert.ok(p.normal && p.sounds["backrooms.fall"].on, "falling, still in control");
    p.location = { ...hole, y: -20 }; await mc.advance(2); assert.ok(p.normal && p.sounds["backrooms.fall"].on, "still falling, far down");
    p.location = { ...hole, y: -40 }; await mc.advance(2);
    assert.ok(!p.hud && p.locked.size === 2 && !p.sounds["backrooms.fall"].on && p.sounds["backrooms.hum"].level === 0); assert.ok(hurt("fall"), "nothing hurts during the scene");
    await mc.advance(20); const wake = { ...p.location, yaw: p.yaw }, c = columnAt(seed(), Math.floor(wake.x), Math.floor(wake.z));
    assert.ok(c.shape === "air" && !c.hole && wake.y === 65 && p.free && p.effects.has("invisibility")); delete p.sounds["backrooms.drag"];
    let length = 22; while (!p.normal && length < 900) { await mc.advance(1); length++; assert.deepEqual([p.location.x, p.location.z], [wake.x, wake.z]); }
    assert.ok(p.shots.every((s) => s.location.y >= 66 && s.location.y <= 66.62), "sitting height or above, never lying down");
    const last = p.shots.at(-1), dark = p.fades[1][0] - p.fades[0][0];
    if (mode === "Survival") console.log(`falling scene: ${(length / 20).toFixed(1)}s, dark for ${(dark / 20).toFixed(1)}s, ${p.shots.length} camera moves`);
    assert.ok(p.fades[0][1].fadeInTime + p.fades[0][1].holdTime > dark / 20, "stays black until the eyes open");
    assert.ok(Math.abs(last.location.x - wake.x) + Math.abs(last.location.z - wake.z) < 1e-6 && last.location.y === 66.62 && last.rotation.y === wake.yaw, "camera ends where first person begins");
    assert.ok(length > 200 && length < 500 && p.sounds["backrooms.hum"].level === 1 && p.sounds["backrooms.drag"] && !p.d["backrooms:dreaming"]);
    await mc.advance(30); assert.ok(p.normal); assert.equal(p.deaths, 0);
  }
  p.mode = "Survival";
  // Cut short: leaving by command, a camera that fails, and quitting the game. Nobody stays frozen.
  p.location = { ...hole, y: -40 }; await mc.advance(60); assert.ok(!p.normal); commands["backrooms:leave"]({ sourceEntity: p }); await mc.advance(200); assert.ok(p.normal && p.dimension.id === "minecraft:overworld");
  await go("holes"); p.breakCamera = true; p.location = { ...hole, y: -40 }; await mc.advance(40); assert.ok(p.normal && p.location.y === 65 && errors.pop().includes("camera broke")); p.breakCamera = false;
  p.location = { ...hole, y: -40 }; await mc.advance(60); p.isValid = false; mc.players.length = 0; mc.h.leave({ playerId: p.id }); await mc.advance(200);
  p.isValid = true; p.free = p.hud = false; p.locked.add(1).add(2); p.effects.add("invisibility"); mc.players.push(p); assert.ok(p.d["backrooms:dreaming"]); await mc.advance(2);
  assert.ok(p.normal && !p.d["backrooms:dreaming"], "given back when they return"); p.humming = 1; p.location = edge; await mc.advance(2);
  p.mode = "Spectator"; p.location = { ...hole, y: -40 }; await mc.advance(5); assert.ok(p.normal); p.mode = "Survival"; p.location = edge; await mc.advance(2);
  p.location = { x: at.x + 0.5, y: 50, z: at.z + 0.5 }; await mc.advance(1); assert.equal(p.location.y, 65); assert.equal(p.deaths, 0);

  // Vanilla mobs: gone when they spawn by themselves, kept when someone puts them there. Nothing else is touched.
  const { x: px, y: py, z: pz } = p.location, near4 = { location: { x: px + 4, y: py, z: pz } }, far40 = { location: { x: px + 40, y: 71, z: pz } };
  const spawn = (type, families, where, dim = p.dimension, cause = "Spawned") => { const m = new mc.Mob(dim, type, 0, families, where); mc.h.spawn({ entity: m, cause }); return m; };
  const hostile = ["zombie", "monster", "mob"], over = mc.world.getDimension("minecraft:overworld");
  assert.ok(!spawn("minecraft:zombie", hostile, far40).isValid && !spawn("minecraft:bat", ["bat", "mob"], far40).isValid);
  assert.ok(!spawn("minecraft:enderman", ["enderman", ...hostile], near4).isValid, "being close is no invitation");
  const egg = () => mc.h.use({ player: p, block: { typeId: "backrooms:carpet", location: near4, dimension: p.dimension }, itemStack: { typeId: "minecraft:zombie_spawn_egg" }, isFirstEvent: true });
  egg(); assert.ok(!spawn("minecraft:zombie", hostile, far40).isValid, "not from that far"); await mc.advance(11); assert.ok(!spawn("minecraft:zombie", hostile, near4).isValid, "not from an egg long ago"); egg();
  const kept = [spawn("minecraft:zombie", hostile, near4), spawn("minecraft:zombie", hostile, { location: { ...p.location } }), spawn("minecraft:zombie", hostile, { ...far40, nameTag: "Ann" }), spawn("minecraft:item", [], far40), spawn("backrooms:thing", hostile, far40),
    spawn("minecraft:zombie", hostile, far40, over), new mc.Mob(p.dimension, "minecraft:zombie", 0, hostile, { ...far40, nameTag: "Bob" })];
  const leftover = new mc.Mob(p.dimension, "minecraft:creeper", 0, ["creeper", "monster", "mob"], far40);
  await mc.advance(41); assert.ok(!leftover.isValid, "old ones are swept up"); assert.ok(kept.every((m) => m.isValid));

  // Peripheral Shift: only behind you, only at a distance, and never through a player's own blocks.
  await go("halls"); await mc.advance(60); let shifts = 0;
  for (let n = 0; n < 40; n++) {
    p.view = { x: Math.cos(n), y: 0, z: Math.sin(n) }; d.log.length = 0; commands["backrooms:shift"]({ sourceEntity: p }); await mc.advance(1);
    for (const [k, was, now] of d.log) if (was !== now && !/light/.test(now + was)) {
      const [x, , z] = k.split(",").map(Number), dx = x + 0.5 - p.location.x, dz = z + 0.5 - p.location.z, far = Math.hypot(dx, dz); shifts++;
      assert.ok(far > 6, "too close"); assert.ok((dx * p.view.x + dz * p.view.z) / far < 0.35, "in plain sight");
    }
  }
  assert.ok(shifts > 100 && p.msgs.some((m) => m.startsWith("Shifted"))); p.msgs.length = 0;
  assert.ok(JSON.parse(mc.world.getDynamicProperty("backrooms:shifts")).length > 0);
  // Leaving blocks behind: that place changes, soon, silently, but never in view. Without them it can take ages.
  mc.world.setDynamicProperty("backrooms:shifts", "[]"); let quick = 0, tries = 0, eaten = 0, chests = 0, bases = 0;
  for (let n = 0; n < 12; n++) {
    { const s = L.safeSpot(seed(), Math.floor(Math.random() * 40000), Math.floor(Math.random() * 40000)); p.location = { x: s.x + 0.5, y: 65, z: s.z + 0.5 }; } // somewhere else every time
    await go(n % 2 ? "rooms" : "halls"); await mc.advance(40); const D = p.dimension, me = p.location, cell = L.cellCentre(seed(), Math.floor(me.x), Math.floor(me.z)), c = L.cellAt(seed(), cell.x, cell.z); if (!L.canShift(seed(), c.i, c.j)) continue;
    const beside = (x) => { while (L.columnAt(seed(), Math.floor(x), Math.floor(me.z)).thin) x++; return { ...me, x }; }; // standing in the way out would take them home
    const put = []; for (let a = -4; a <= 5; a++) for (let b = -4; b <= 5; b++) { const at = { x: cell.x + a, y: 66, z: cell.z + b }; if (D.getBlock(at).typeId !== "minecraft:air") continue; const chest = (a + b) % 3 === 0, b2 = { typeId: chest ? "minecraft:chest" : "minecraft:dirt", getComponent: () => (chest ? {} : undefined) }; D.m.set(D.k(at), b2); put.push([at, b2.typeId]); mc.h.place({ player: p, block: { location: at, dimension: D } }); }
    p.view = { x: 1, y: 0, z: 0 }; p.location = beside(cell.x + 3); D.log.length = 0; await mc.advance(20); const mine = () => D.log.filter(([k]) => { const [x, , z] = k.split(",").map(Number); return Math.abs(x - cell.x) < 7 && Math.abs(z - cell.z) < 7; }).filter(([, a, b]) => !/light|thin_wall/.test(a + b));
    const unseen = (why) => { for (const [k, a, b] of D.log) if (a !== b && !/light/.test(a + b)) { const [x, , z] = k.split(",").map(Number), dx = x + .5 - p.location.x, dz = z + .5 - p.location.z, far = Math.hypot(dx, dz); assert.ok(far > (/almond_bottle|crate/.test(a + b) ? 3 : 4) - 1e-6 && (far > 70 || (dx * p.view.x + dz * p.view.z) / far < 0.6), `${why}: ${a} > ${b} at ${dx},${dz}`); } };
    unseen("not in front of them");
    D.log.length = 0; p.location = beside(cell.x + 14); p.view = { x: -1, y: 0, z: 0 }; await mc.advance(20); assert.equal(mine().length, 0, "not while they look at it"); unseen("looking back");
    D.log.length = 0; p.view = { x: 1, y: 0, z: 0 }; await mc.advance(12); unseen("just turned away"); tries++; if (mine().length) quick++;
    for (const [at, was] of put) { const now = D.getBlock(at).typeId; if (was === "minecraft:chest") { assert.equal(now, was, "chests are never taken"); chests++; } else if (now !== was) eaten++; }
    // Go away for a moment, and it is all gone. Only what holds something is still standing there.
    D.log.length = 0; p.location = beside(cell.x + 44); await mc.advance(24); unseen("while away");
    for (const [at, was] of put) { const now = D.getBlock(at).typeId; if (was === "minecraft:chest") assert.equal(now, was); else { assert.ok(now === "minecraft:air" || now.startsWith("backrooms:"), now); assert.equal(now, "backrooms:" + L.keyAt(seed(), at.x, at.y, at.z).split("|")[0] === "backrooms:air" ? "minecraft:air" : now); } } bases++;
    for (const [at, was] of put) if (D.getBlock(at).typeId === was) D.m.delete(D.k(at));
    for (const [at, was] of put) mc.h.break({ block: { location: at, dimension: D }, brokenBlockPermutation: { type: { id: was } } });
    p.location = me; await mc.advance(240);
  }
  console.log(`disturbed places: ${quick} of ${tries} changed within a second of looking away; ${eaten} blocks swallowed, ${chests} chests kept; ${bases} bases gone`);
  assert.ok(quick / tries > 0.7 && eaten > 0 && chests > 0 && bases === tries); assert.equal(mc.world.getDynamicProperty("backrooms:disturbed"), "[]", "forgotten once cleared away"); await go("halls"); p.msgs.length = 0;
  // Steps of nobody: rare, wherever you are, and never because of something you did.
  const play = p.playSound, heard = []; p.playSound = function (n, o) { if (n === "backrooms.steps") heard.push(mc.now?.() ?? 0); return play.call(this, n, o); };
  await mc.advance(15000); p.playSound = play; console.log(`phantom steps: ${heard.length} times in 12 minutes`); assert.ok(heard.length >= 1 && heard.length <= 4); p.msgs.length = 0;
  p.location = { ...p.location, y: 50 }; await mc.advance(1); assert.equal(p.location.y, 65);
  // Things wait until they have been seen. After that, only for as long as someone keeps an eye on them.
  const use = async (x, y, z) => { const b = d.getBlock({ x, y, z }), e = { player: p, block: { typeId: b.typeId, permutation: b, location: { x, y, z }, dimension: d }, isFirstEvent: true, cancel: false }; mc.h.use(e); await mc.advance(1); return e.cancel; };
  const look = (x, z) => { const h = p.getHeadLocation(), v = { x: x + .5 - h.x, y: 65.3 - h.y, z: z + .5 - h.z }, n = Math.hypot(v.x, v.y, v.z); p.view = { x: v.x / n, y: v.y / n, z: v.z / n }; };
  const back = () => { p.view = { x: -p.view.x, y: 0, z: -p.view.z }; };
  const fates = {}; for (const kind of ["almond_water", "crate"]) for (let n = 0; n < 60 && ((fates[kind]?.tries ?? 0) < 7 || kind !== "crate" && !fates[kind].moved); n++) { // about half the bottles move
    const id = kind === "crate" ? "backrooms:crate" : "backrooms:almond_bottle", f = fates[kind] ??= { tries: 0, gone: 0, moved: 0 };
    { const s = L.safeSpot(seed(), Math.floor(Math.random() * 30000), Math.floor(Math.random() * 30000)); p.location = { x: s.x + .5, y: 65, z: s.z + .5 }; }
    const v = L.findArea(seed(), kind, Math.floor(p.location.x), Math.floor(p.location.z)), at = [v.x + (v.yaw === -90 ? 1 : -1), v.z];
    p.view = { x: 0, y: 1, z: 0 }; commands["backrooms:goto"]({ sourceEntity: p }, kind); await mc.advance(90); p.view = { x: v.yaw === -90 ? -1 : 1, y: 0, z: 0 }; // sees nothing on the way, and has its back to it
    p.location = { x: v.x + (v.yaw === -90 ? -2 : 2) + .5, y: 65, z: v.z + .5 }; if (L.columnAt(seed(), Math.floor(p.location.x), v.z).shape !== "air") p.location.x = v.x + .5;
    const there = () => d.getBlock({ x: at[0], y: 65, z: at[1] }).typeId === id; assert.ok(there(), `waits while nobody has seen it: ${kind} ${JSON.stringify([v, at, p.location, L.areaAt(seed(), ...at), L.keyAt(seed(), at[0], 65, at[1]), d.getBlock({ x: at[0], y: 65, z: at[1] }).typeId, d.log.filter(([k]) => k === `${at[0]},65,${at[1]}`), errors, p.msgs])}`); await mc.advance(200); assert.ok(there());
    const far = Math.hypot(p.location.x - at[0], p.location.z - at[1]) >= 3; look(...at); await mc.advance(200); assert.ok(there(), "never while it is watched"); if (!far) continue; f.tries++;
    d.log.length = 0;
    back(); await mc.advance(600); if (!there()) { f.gone++; if (kind !== "crate" && d.log.some(([, , b]) => b === "backrooms:almond_bottle")) f.moved++; }
  }
  console.log("things:", JSON.stringify(fates)); for (const f of Object.values(fates)) assert.ok(f.tries >= 7 && f.gone >= f.tries - 2, JSON.stringify(fates)); assert.ok(fates.almond_water.moved >= 1);
  p.bag.length = 0; for (const [name, n] of [["flashlight", 5], ["batteries", 99], ["almond_water"]]) commands["backrooms:gimme"]({ sourceEntity: p }, name, n); await mc.advance(1);
  assert.deepEqual(p.bag.map((i) => i.split(":")[1]).sort(), ["almond_water", "batteries", "flashlight"]); assert.ok(p.bag.some((i) => /smells like almonds$/.test(i)));
  p.bag.length = 0; d.items.length = 0;
  for (const kind of ["almond_water", "crate"]) { let v; for (let n = 0; !v; n++) { const s = L.safeSpot(seed(), 50000 + n * 900, 50000), w = L.findArea(seed(), kind, s.x, s.z); if (w) v = w; } p.view = { x: 0, y: 1, z: 0 }; p.location = { x: v.x + .5, y: 65, z: v.z + .5 }; commands["backrooms:goto"]({ sourceEntity: p }, kind); await mc.advance(90);
    const at = [v.x + (v.yaw === -90 ? 1 : -1), v.z]; look(...at); assert.ok(await use(at[0], 65, at[1])); assert.equal(d.getBlock({ x: at[0], y: 65, z: at[1] }).typeId, "minecraft:air"); await mc.advance(20); }
  assert.ok(p.bag.length === 1 && /^backrooms:almond_water:.*smells like almonds$/.test(p.bag[0])); assert.deepEqual(d.items.map(([t]) => t), ["loot:backrooms/crate", "minecraft:diamond"]);
  mc.h.consume({ source: p, itemStack: { typeId: "backrooms:almond_water" } }); assert.ok(p.effects.has("regeneration")); p.effects.clear();
  // By flashlight: only where it is dark, and nothing of it left when it is off.
  p.view = { x: 0, y: -1, z: 0 }; const lamp = new mc.ItemStack("backrooms:flashlight"); lamp.getDynamicProperty = () => true; p.held = lamp;
  const seen = []; const plain = p.spawnParticle; p.spawnParticle = (id, l, m) => { if (id.startsWith("backrooms:beam")) seen.push([id, m.v]); else plain.call(p, id, l, m); };
  await go("rooms"); mc.h.itemUse({ source: p, itemStack: lamp }); await mc.advance(20); assert.equal(seen.length, 0, "no use in the light");
  await go("blackout"); for (let n = 0; n < 8 && !seen.length; n++) await mc.advance(5); await mc.advance(10); assert.ok(seen.some(([s]) => s === "backrooms:beam_own")); assert.deepEqual(p.fog, ["backrooms:level_0_beam"]); assert.ok(looks.get("L.AmbientIlluminance") > 0 && looks.get("L.AmbientIlluminance") < .02, "a flashlight, not a lamp");
  p.graphicsMode = "Fancy"; seen.length = 0; await mc.advance(2); const lights = seen.filter(([s]) => s === "backrooms:beam_light"); assert.ok(lights.length && lights.every(([, v]) => v["variable.layers"] === 1));
  p.graphicsMode = "Deferred"; seen.length = 0; await mc.advance(3); assert.ok(seen.length && !seen.some(([s]) => s === "backrooms:beam_light" || s === "backrooms:beam_spot"), "solid black there"); assert.ok(p.dimension.models > 0); assert.ok(p.dimension.shapes.has(1), `the whole circle on an open floor, not ${[...p.dimension.shapes]}`);
  for (const gone of ["beam", "beamsize", "beamtest", "beamdark", "beamboost", "beamedge", "beamgrey", "testcard"]) assert.ok(!commands["backrooms:" + gone], gone);
  mc.h.itemUse({ source: p, itemStack: lamp }); await mc.advance(3); seen.length = 0; await mc.advance(10); assert.equal(seen.length, 0); assert.equal(p.dimension.models, 0); assert.equal(looks.get("L.AmbientIlluminance"), 0.002); assert.deepEqual(p.fog, ["backrooms:level_0_dark"]); p.held = undefined;
  p.view = { x: 1, y: 0, z: 0 };
  p.spawnParticle = plain; p.msgs.length = 0;
  // Reset: the Manila Room you are in stays, block for block, with your things in it. Everything further away is another level.
  const put = (x, y, z, typeId) => d.m.set(`${x},${y},${z}`, { typeId, getComponent: () => ({}) });
  const around = (x, z) => { const [cx, cz] = [x >> 4, z >> 4], out = []; for (let a = (cx - 4) * 16; a < (cx + 5) * 16; a++) for (let b = (cz - 4) * 16; b < (cz + 5) * 16; b++) for (let y = 63; y < 72; y++) { const q = d.m.get(`${a},${y},${b}`); out.push((q?.typeId ?? "") + JSON.stringify(q?.s ?? "")); } return out; };
  await go("halls"); const camp = { x: Math.floor(p.location.x), z: Math.floor(p.location.z) }; put(camp.x, 65, camp.z, "minecraft:chest"); put(camp.x, 90, camp.z, "minecraft:stone"); d.mobs.length = 0;
  for (let n = 0; n < 9 && Math.hypot(p.location.x - camp.x, p.location.z - camp.z) < 260; n++) { commands["backrooms:goto"]({ sourceEntity: p }, "manila", true); await mc.advance(90); }
  assert.ok(Math.hypot(p.location.x - camp.x, p.location.z - camp.z) >= 260); { const r = L.radioAt(seed(), Math.floor(p.location.x), Math.floor(p.location.z)); p.location = { x: r.x + 2.5, y: 65, z: r.z + 1.5 }; } await mc.advance(40);
  p.view = { x: 1, y: 0, z: 0 }; const me = { ...p.location }, [mx, mz] = [Math.floor(me.x), Math.floor(me.z)]; put(mx + 1, 65, mz, "minecraft:chest");
  const item = new mc.Mob(d, "minecraft:item", camp.x, ["item"]); item.location = { x: camp.x, y: 65, z: camp.z };
  let unshifted = false; const was = around(mx, mz), oldSeed = seed(), campBefore = JSON.stringify(L.chunkBoxes(oldSeed, camp.x >> 4, camp.z >> 4)); p.msgs.length = 0; d.log.length = 0;
  commands["backrooms:reset"]({ sourceEntity: p }); await mc.advance(1);
  assert.ok(seed() !== oldSeed && p.msgs.length === 1 && /reset/.test(p.msgs[0])); p.msgs.length = 0;
  { const now = around(mx, mz), odd = now.filter((v, k) => v !== was[k]).length; assert.ok(odd <= d.log.length, `${odd} blocks changed, ${d.log.length} of them by an ordinary shift`); if (!d.log.length) unshifted = true; } assert.deepEqual(p.location, me); assert.ok(L.columnAt(seed(), mx, mz).manila);
  assert.notEqual(JSON.stringify(L.chunkBoxes(seed(), camp.x >> 4, camp.z >> 4)), campBefore);
  p.location = { x: camp.x + 0.5, y: 65, z: camp.z + 0.5 }; await mc.advance(40);
  assert.notEqual(d.getBlock({ ...camp, y: 65 }).typeId, "minecraft:chest"); assert.equal(d.getBlock({ ...camp, y: 90 }).typeId, "minecraft:air"); assert.ok(!item.isValid);
  { const [ox, oz] = [(camp.x >> 4) * 16, (camp.z >> 4) * 16]; let wrong = 0; for (let x = ox; x < ox + 16; x++) for (let z = oz; z < oz + 16; z++) for (let y = 65; y < 69; y++) { const want = L.keyAt(seed(), x, y, z).split("|")[0]; if (d.getBlock({ x, y, z }).typeId !== (want === "air" ? "minecraft:air" : `backrooms:${want}`)) wrong++; } assert.ok(wrong < 40, `rebuilt to the new layout, ${wrong} off`); }
  console.log(`reset: around you ${unshifted ? "nothing changed at all" : "one ordinary shift"}`);
  const later = d.fills; p.location = me; await mc.advance(40); assert.equal(d.getBlock({ x: mx + 1, y: 65, z: mz }).typeId, "minecraft:chest", "coming back changes nothing"); assert.ok(d.fills - later < 4000);
  const saved = JSON.parse(mc.world.getDynamicProperty("backrooms:eras")); assert.ok(saved.length === 1 && saved[0].seed === oldSeed);
  // The way out: quiet from far off, louder the closer you are, its light comes and goes, and walking into it takes you home.
  assert.deepEqual(p.music, ["backrooms.silence"]);
  commands["backrooms:goto"]({ sourceEntity: p }, "exit"); await mc.advance(120);
  { const { x, z } = p.location, c = L.cellAt(seed(), Math.floor(x), Math.floor(z)), wall = L.exitIn(seed(), c.i, c.j); assert.equal(wall.length, 2);
    const [dx, dz] = wall[0].side ? [0, 1] : [1, 0], loud = p.sounds["backrooms.home"].level; assert.ok(p.sounds["backrooms.home"].on && loud > .8, `${loud}`);
    const face = () => wall.flatMap((w) => [65, 66, 67, 68].map((y) => d.getBlock({ x: w.x, y, z: w.z }))), torn = () => face().filter((q) => q.permutation.s["backrooms:glitch"]).length;
    let whole = 0, broken = 0; d.slivers = []; for (let n = 0; n < 600; n++) { await mc.advance(1); assert.ok(face().every((q, k) => q.typeId === "backrooms:thin_wall" && q.permutation.s["backrooms:low"] === (k % 4 === 0))); if (torn()) broken++; else whole++; }
    assert.ok(broken > 20 && whole > broken, `whole for ${whole} ticks, broken for ${broken}`); assert.ok(d.slivers.length > 20);
    for (const [id, l] of d.slivers) { assert.equal(id, "backrooms:sliver"); const off = wall[0].side ? l.z - wall[0].z : l.x - wall[0].x; assert.ok(off < 0 && off > -.12 || off > 1 && off < 1.12, "in front of the wall, not inside it"); }
    p.location = { x: x + dx * 14, y: 65, z: z + dz * 14 }; await mc.advance(11); assert.ok(p.sounds["backrooms.home"].level < loud);
    p.location = { x: wall[0].x + .5 + dx * .45, y: 65, z: wall[0].z + .5 + dz * .45 }; await mc.advance(80); assert.ok(!p.sounds["backrooms.home"].on); assert.equal(torn(), 0, "left whole"); }
  assert.equal(p.dimension.id, "minecraft:overworld"); assert.equal(p.location.y, 71); assert.deepEqual(p.music, []); assert.equal(p.humming, 0); assert.equal(p.fog.length, 0);
  assert.equal(looks.size, 0, "look must reset outside"); assert.equal(mc.world.areas.size, 0); assert.deepEqual(errors, []); assert.deepEqual(p.msgs, []);
  // An accident: walking about, or landing. Never standing still, falling, flying or being teleported. And hardly ever.
  const luck = Math.random, odds = async (act) => { await mc.advance(2); const asked = []; let least = 1; act(); const spy = () => { asked.push(1); return least; }; Math.random = spy; await mc.advance(1); Math.random = luck; return asked.length; };
  assert.equal(await odds(() => {}), 0); assert.equal(await odds(() => { p.location = { ...p.location, x: p.location.x + .25 }; }), 1); assert.equal(await odds(() => { p.location = { ...p.location, x: p.location.x + 60 }; }), 0);
  assert.equal(await odds(() => { p.isFalling = true; p.location = { ...p.location, y: p.location.y - 5, x: p.location.x + .1 }; }), 0); assert.equal(await odds(() => { p.isFalling = false; }), 1, "landing");
  const chance = async (value) => { p.location = { ...p.location, x: p.location.x + .25 }; Math.random = () => { Math.random = luck; return value; }; await mc.advance(1); Math.random = luck; await mc.advance(80); return p.dimension.id; };
  assert.equal(await chance(1e-6), "minecraft:overworld", "not even one in a million"); await mc.advance(2); assert.equal(await chance(1e-9), "backrooms:level_0"); assert.deepEqual(errors, []);

  // The Locator Bar would give your friends away. One person has nobody on it; two or more, and it is off until they are not.
  assert.deepEqual(mc.ran, [], "nothing to hide from one person");
  // Groups: in from about the same spot at about the same time. They still land far apart.
  const info = console.info, notes = []; console.info = (m) => notes.push(m);
  const person = (id, x) => { const q = new mc.Player(); q.id = q.name = id; q.location = { x, y: 64, z: 9000 }; return q; }, groupOf = (q) => q.d["backrooms:group"];
  const goIn = (...who) => { for (const q of who) commands["backrooms:enter"]({ sourceEntity: q }); return mc.advance(2); };
  const [a, b, c, e, f, g] = [person("a", 9000), person("b", 9005), person("c", 9003), person("e", 9020), person("f", 9001), person("g", 9002)]; mc.players.push(a, b, c, e, f, g);
  await goIn(a); assert.equal(groupOf(a), undefined, "one person is not a group"); await mc.advance(280);
  await goIn(b, e); assert.equal(groupOf(a), "Group1"); assert.equal(groupOf(b), "Group1"); assert.equal(groupOf(e), undefined, "too far away");
  await goIn(c); assert.equal(groupOf(c), "Group1", "a third joins them"); await goIn(c); assert.equal(notes.length, 2, "asking twice changes nothing");
  await mc.advance(100); for (const q of [a, b, c, e]) assert.equal(q.dimension.id, "backrooms:level_0");
  assert.ok(Math.hypot(a.location.x - b.location.x, a.location.z - b.location.z) > 50, "scattered");
  await mc.advance(210); await goIn(f); assert.equal(groupOf(f), undefined, "too late"); await goIn(g); assert.equal(groupOf(g), "Group2"); assert.equal(groupOf(f), "Group2"); assert.equal(groupOf(a), "Group1");
  await mc.advance(700); commands["backrooms:leave"]({ sourceEntity: a }); await mc.advance(80); assert.equal(a.dimension.id, "minecraft:overworld"); assert.equal(groupOf(a), undefined, "out of the Backrooms, out of the group");
  assert.equal(groupOf(b), "Group1"); assert.equal(groupOf(c), "Group1", "the others are still one");
  c.location = { x: 0, y: 70, z: 0 }; c.dimension = a.dimension; await mc.advance(2); assert.equal(groupOf(c), undefined, "died and woke up at home"); assert.equal(groupOf(b), "Group1");
  f.dimension = mc.world.getDimension("backrooms:level_1"); await mc.advance(5); assert.equal(groupOf(f), "Group2", "another level is still the Backrooms"); a.location = { x: 5000, y: 64, z: 9000 };
  await goIn(a); assert.equal(groupOf(a), undefined, "alone this time"); await mc.advance(80); assert.equal(a.dimension.id, "backrooms:level_0");
  commands["backrooms:leave"]({ sourceEntity: a }); await mc.advance(80); b.dimension = a.dimension; b.location = { x: 5001, y: 64, z: 9000 }; await goIn(b); assert.equal(groupOf(b), undefined, "the other one had already left again");
  assert.deepEqual(mc.ran, ["gamerule playerwaypoints off"], "switched off once, for as long as they are in there"); assert.ok(mc.world.getDynamicProperty("backrooms:bar_hidden"));
  await mc.advance(100); for (const q of mc.players) if (q !== b) q.dimension = a.dimension === b.dimension ? mc.world.getDimension("minecraft:overworld") : a.dimension; await mc.advance(3);
  assert.deepEqual(mc.ran, ["gamerule playerwaypoints off", "gamerule playerwaypoints everyone"], "and back on once"); assert.equal(mc.world.getDynamicProperty("backrooms:bar_hidden"), undefined);
  assert.equal(mc.world.getDynamicProperty("backrooms:groups"), 2); await mc.advance(100); console.info = info; assert.deepEqual(errors, []);
});
