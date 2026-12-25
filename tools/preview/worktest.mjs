// Runs the real army scripts in a tiny block world and checks that shadows gather, deliver,
// heal and take items:  node tools/preview/worktest.mjs
import { register } from "node:module";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("./dump.mjs", import.meta.url), "utf8");
const ENUMS = eval(/const ENUMS = (\[[\s\S]*?\]);/.exec(src)[1]).filter((n) => !["BlockVolume", "BlockTypes", "MolangVariableMap", "EnchantmentTypes"].includes(n));
const mock = `
const subs = {}; const sig = new Proxy({}, { get: (t, k) => ({ subscribe(f) { (subs[k] ??= []).push(f); return f; }, unsubscribe() {} }) });
const G = globalThis.__g = { subs, ints: [], outs: [], tick: 1000 };
export const system = { get currentTick() { return G.tick; }, run(f) { G.outs.push([G.tick + 1, f]); }, runTimeout(f, n = 1) { G.outs.push([G.tick + n, f]); return 1; }, runInterval(f, n = 1) { G.ints.push([f, n]); return 1; }, runJob() {}, clearRun() {}, waitTicks: async () => {}, beforeEvents: sig, afterEvents: sig };
const dyn = new Map();
export const world = { beforeEvents: sig, afterEvents: sig, getAllPlayers: () => G.players, getPlayers: () => G.players, getDimension: (id) => G.dim(id), getEntity: (id) => G.entities.find((e) => e.id === id && e.isValid),
  getDynamicProperty: (k) => dyn.get(k), setDynamicProperty: (k, v) => dyn.set(k, v), getDynamicPropertyIds: () => [], sendMessage() {}, structureManager: G.sm = {}, getAbsoluteTime: () => 0, getTimeOfDay: () => 0, getLootTableManager: () => G.loot };
export class Player {} export class Entity {}
const MAX = (id) => (/sword|_axe|pickaxe|shovel|_hoe|helmet|totem|bow|shield/.test(id) ? 1 : 64);
export class ItemStack { constructor(id, n = 1) { this.typeId = id; this.amount = n; this.maxAmount = MAX(id); this.lockMode = "none"; this.ench = []; this.lore = []; this.damage = 0; }
  get isStackable() { return this.maxAmount > 1; } isStackableWith(o) { return this.isStackable && o.typeId === this.typeId; } getLore() { return this.lore; } setLore(l) { this.lore = l; } hasComponent() { return false; }
  getComponent(c) { const it = this; if (this.maxAmount > 1) return undefined; return c.includes("enchant") ? { getEnchantments: () => it.ench, addEnchantment: (e) => it.ench.push(e) } : c.includes("durab") ? { get damage() { return it.damage; }, set damage(v) { it.damage = v; } } : undefined; }
  clone() { const n = new ItemStack(this.typeId, this.amount); n.ench = [...this.ench]; n.lore = [...this.lore]; n.damage = this.damage; n.nameTag = this.nameTag; return n; } }
export const ItemLockMode = { none: "none", inventory: "inventory", slot: "slot" };
export const EnchantmentTypes = { get: (id) => ({ id }) }; export const BlockTypes = { get: (id) => ({ id }) };
export class MolangVariableMap { setColorRGB() {} } export class BlockVolume { constructor(a, b) { this.from = a; this.to = b; } }
`;
const enumSrc = ENUMS.map((n) => `export const ${n} = new Proxy(class {}, { get: (t, k) => k === "prototype" ? t.prototype : String(k) });`).join("\n");
const ui = `export const FormCancelationReason = {}; export class ActionFormData {} export class ModalFormData {} export class MessageFormData {}`;
register("data:text/javascript," + encodeURIComponent(`export async function resolve(s, c, n) { if (s.startsWith("@minecraft/server")) return { url: s.endsWith("ui") ? "mock:ui" : "mock:server", shortCircuit: true, format: "module" }; return n(s, c); }
export async function load(u, c, n) { if (u === "mock:server") return { format: "module", shortCircuit: true, source: ${JSON.stringify(mock + enumSrc)} }; if (u === "mock:ui") return { format: "module", shortCircuit: true, source: ${JSON.stringify(ui)} }; return n(u, u.startsWith("file:") ? { ...c, format: "module" } : c); }`));

const BP = new URL("../../SoloLeveling_BP/scripts/", import.meta.url).href;
const { ItemStack, Player } = await import("@minecraft/server");
const G = globalThis.__g;
const mc = (x) => (x.includes(":") ? x : "minecraft:" + x);
// ------------------------------------------------------------ world
const blocks = new Map();
const K = (x, y, z) => `${x},${y},${z}`;
const set = (x, y, z, id, st = {}) => blocks.set(K(x, y, z), { id: mc(id), st });
const base = (y) => (y < 60 ? "minecraft:stone" : y < 63 ? "minecraft:dirt" : y === 63 ? "minecraft:grass_block" : "minecraft:air");
const perm = (id, st) => ({ getState: (k) => st[k], withState: (k, v) => ({ id, st: { ...st, [k]: v } }) });
function block(p) {
  const { x, y, z } = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) };
  const b = blocks.get(K(x, y, z)) ?? { id: base(y), st: {} };
  return { location: { x, y, z }, typeId: b.id, isAir: b.id === "minecraft:air", isLiquid: /water|lava/.test(b.id), permutation: perm(b.id, b.st), setType: (id) => set(x, y, z, id), setPermutation: (q) => blocks.set(K(x, y, z), q),
    above: () => block({ x, y: y + 1, z }), below: () => block({ x, y: y - 1, z }), north: () => block({ x, y, z: z - 1 }), south: () => block({ x, y, z: z + 1 }), east: () => block({ x: x + 1, y, z }), west: () => block({ x: x - 1, y, z }) };
}
const d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
G.entities = [];
let ids = 0, steps = 0;
const dim = {
  id: "minecraft:overworld", heightRange: { min: -64, max: 320 }, getBlock: block, spawnParticle() {}, playSound() {}, runCommand: (c) => { throw new Error("command " + c); }, setBlockType: (l, id) => set(l.x, l.y, l.z, id),
  getBlocks(v, o) {
    const out = [];
    for (let x = v.from.x; x <= v.to.x; x++) for (let y = v.from.y; y <= v.to.y; y++) for (let z = v.from.z; z <= v.to.z; z++) if (o.includeTypes.includes(block({ x, y, z }).typeId)) out.push({ x, y, z });
    out.sort((a, b) => d2(a, o.location) - d2(b, o.location));
    return { getBlockLocationIterator: () => out.slice(0, o.closest)[Symbol.iterator]() };
  },
  getEntities: (o = {}) => G.entities.filter((e) => e.isValid && (!o.type || e.typeId === o.type) && (!o.families || (o.families[0] === "sl_shadow" && e.typeId.startsWith("sl:shadow"))) && (!o.tags || o.tags.every((t) => e.tags.has(t))) && (!o.location || d2(e.location, o.location) <= o.maxDistance ** 2)),
  getPlayers: (o = {}) => G.players.filter((p) => !o.location || d2(p.location, o.location) <= o.maxDistance ** 2),
  spawnEntity: (t, l) => entity(t, l), spawnItem: (it, l) => { const e = entity("minecraft:item", l); e.stack = it; return e; },
};
G.dim = (id) => (id.includes("overworld") ? dim : { ...dim, id, getEntities: () => [] });
Object.assign(G.sm, { saves: new Map(), get(n) { return this.saves.get(n); }, delete(n) { this.saves.delete(n); }, createFromWorld(n, d, b) { this.saves.set(n, dim.getEntities({ location: { x: b.x + .5, y: b.y, z: b.z + .5 }, maxDistance: 2 })); }, place(n, d, b) { for (const e of this.saves.get(n)) { if (e.isValid) continue; const c = Object.assign(Object.create(Object.getPrototypeOf(e)), e, { isValid: true, id: "e" + ++ids, location: { x: b.x + .5, y: b.y, z: b.z + .5 } }); G.entities.push(c); } } });
G.loot = { generateLootFromBlock(b, tool) {
  const id = b.typeId.slice(10), t = ["wooden", "stone", "iron", "diamond"].findIndex((x) => tool?.typeId.includes(x));
  if (/diamond_ore/.test(id)) return t >= 2 ? [new ItemStack("minecraft:diamond", 1)] : undefined;
  if (/iron_ore/.test(id)) return t >= 1 ? [new ItemStack("minecraft:raw_iron", 1)] : undefined;
  if (id === "wheat") return [new ItemStack("minecraft:wheat", 1), new ItemStack("minecraft:wheat_seeds", 2)];
  return [new ItemStack("minecraft:" + (id === "stone" ? "cobblestone" : id === "grass_block" ? "dirt" : id), 1)];
} };
const bag = (n) => { const s = Array(n).fill(undefined); return { size: n, getItem: (i) => s[i]?.clone(), setItem: (i, v) => (s[i] = v?.clone()), get emptySlotsCount() { return s.filter((x) => !x).length; },
  addItem(it) { let left = it.amount; for (let i = 0; i < n && left; i++) { if (s[i] && !(s[i].isStackableWith(it) && s[i].amount < 64)) continue; const k = Math.min(left, (s[i] ? 64 : it.maxAmount) - (s[i]?.amount ?? 0)); if (s[i]) s[i].amount += k; else { s[i] = it.clone(); s[i].amount = k; } left -= k; } if (left) { const r = it.clone(); r.amount = left; return r; } },
  getSlot: (i) => ({ set amount(v) { s[i].amount = v; }, get amount() { return s[i].amount; } }), all: () => s.filter(Boolean) }; };
function entity(typeId, l) {
  const e = { id: "e" + ++ids, typeId, isValid: true, location: { ...l }, dimension: dim, tags: new Set(), props: {}, hp: 40, eq: {}, target: undefined, nameTag: "",
    inv: typeId.includes("vault") ? bag(225) : undefined, addTag: (t) => e.tags.add(t), hasTag: (t) => e.tags.has(t), getTags: () => [...e.tags], triggerEvent() {}, setProperty(k, v) { this.props[k] = v; }, playAnimation: (a) => { if (a.includes("rise")) steps++; }, setRotation() {},
    teleport(p) { this.location = { ...p }; }, remove() { this.isValid = false; }, applyDamage(n, o) { this.target = o.damagingEntity; }, getEffect() {}, addEffect() {}, removeEffect() {},
    getComponent(c) { const s = this; return c.includes("health") ? { get currentValue() { return s.hp; }, effectiveMax: 40, setCurrentValue: (v) => (s.hp = v) } : c.includes("equippable") && typeId.includes("shadow") ? { getEquipment: (k) => s.eq[k]?.clone(), setEquipment: (k, v) => ((s.eq[k] = v?.clone()), true) }
      : c.includes("inventory") && s.inv ? { container: s.inv } : c === "minecraft:item" ? { itemStack: s.stack } : undefined; } };
  G.entities.push(e);
  return e;
}
const store = {};
const player = Object.assign(new Player(), { id: "p1", name: "Jin", typeId: "minecraft:player", isValid: true, selectedSlotIndex: 0, location: { x: 0.5, y: 64, z: 0.5 }, dimension: dim, msgs: [], bars: [], getGameMode: () => "Survival",
  getDynamicProperty: (k) => store[k], setDynamicProperty: (k, v) => (store[k] = v), inv: bag(36), getComponent: (c) => (c.includes("inventory") ? { container: player.inv } : c.includes("health") ? { currentValue: 20, effectiveMax: 20, setCurrentValue() {} } : undefined),
  getEffect() {}, addEffect() {}, removeEffect() {}, playSound() {}, sendMessage: (m) => player.msgs.push(m), hasTag: () => false, getTags: () => [], onScreenDisplay: { setActionBar: (m) => player.bars.push(m), setTitle() {} } });
G.players = [player];
store["sl:data"] = JSON.stringify({ level: 60, int: 60, mp: 700, shadows: ["zombie", "skeleton", "wolf", "iron_golem"].map((t, i) => ({ id: "s" + i, type: t, name: "S" + i, grade: i === 2 ? 0 : 3, base: 0, level: 20, xp: 0, kills: 0, deadUntil: 0 })) });

await import(BP + "data.js");
const army = await import(BP + "army/army.js"), work = await import(BP + "army/work.js"), { give, healAll } = await import(BP + "army/give.js"), { getData } = await import(BP + "data.js");
const D = getData(player), S = D.shadows;
const { sheathe } = await import(BP + "army/tools.js");
let slowest = 0;
async function run(ticks, each) {
  for (let i = 0; i < ticks; i++) {
    G.tick++;
    const due = G.outs.filter(([t]) => t <= G.tick);
    G.outs = G.outs.filter(([t]) => t > G.tick);
    for (const [, f] of due) f();
    for (const e of G.entities) {
      if (!e.isValid || !e.typeId.startsWith("sl:shadow") || !e.target?.isValid) continue;
      const dx = e.target.location.x - e.location.x, dz = e.target.location.z - e.location.z, n = Math.hypot(dx, dz);
      if (n < 0.3) continue;
      const x = e.location.x + (dx / n) * 0.2, z = e.location.z + (dz / n) * 0.2;
      for (const dy of [0, 1, -1]) if (block({ x, y: e.location.y + dy, z }).isAir && block({ x, y: e.location.y + dy + 1, z }).isAir && !block({ x, y: e.location.y + dy - 1, z }).isAir) { e.location = { x, y: Math.floor(e.location.y) + dy, z }; break; }
    }
    const t0 = performance.now();
    for (const [f, n] of G.ints) if (G.tick % n === 0) f();
    slowest = Math.max(slowest, performance.now() - t0);
    each?.();
    await null; await null;
  }
  G.entities = G.entities.filter((e) => e.isValid);
}
let bad = 0;
const ok = (name, c, info = "") => { if (!c) bad++; console.log(c ? "ok  " : "FAIL", name, info); };
const vault = () => { const v = [...G.sm.saves.entries()].filter(([n]) => n.startsWith("slvault")).flatMap(([, l]) => l).filter((e) => e.inv).pop(); const r = {}; for (const it of v?.inv.all() ?? []) r[it.typeId.slice(10)] = (r[it.typeId.slice(10)] ?? 0) + it.amount; return r; };
const count = (id) => { let n = 0; for (const b of blocks.values()) if (b.id === mc(id)) n++; return n; };
const ent = (i) => army.entityOf(player, "s" + i);
for (const s of S) { const err = await army.summon(player, s, { free: true }); if (err) ok("summon", false, err); }
await run(5);
ok("shadows stand on the ground", S.every((_, i) => ent(i).location.y > 63.9 && ent(i).location.y < 65));

// 1 trees, and a log cabin that must survive
const tree = (x, z, h) => { for (let y = 64; y < 64 + h; y++) set(x, y, z, "oak_log"); for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let y = 62 + h; y < 65 + h; y++) if (dx || dz || y >= 64 + h) set(x + dx, y, z + dz, "oak_leaves"); };
tree(8, 8, 5); tree(-9, 6, 6); tree(4, -11, 5);
for (let x = -12; x <= -8; x++) for (let y = 64; y < 67; y++) set(x, y, -10, "oak_log");
set(-10, 67, -10, "oak_planks");
player.inv.setItem(0, Object.assign(new ItemStack("minecraft:iron_axe", 1), { ench: [{ type: { id: "efficiency" }, level: 4 }] }));
player.inv.setItem(1, new ItemStack("minecraft:diamond_sword", 1));
ok("give axe", !give(player, S[0], 0).error && S[0].tools.axe.e[0][1] === 4);
ok("give sword", !give(player, S[0], 1).error && ent(0).eq.Mainhand.typeId === "minecraft:diamond_sword");
work.startWork(player, undefined, "WOOD");
let sawAxe = false;
await run(1500, () => { if (ent(0).eq.Mainhand?.typeId === "minecraft:iron_axe") sawAxe = true; });
ok("trees felled, cabin intact", count("oak_log") === 15, `logs left ${count("oak_log")}`);
ok("saplings replanted", count("oak_sapling") === 3, count("oak_sapling"));
ok("axe in hand while working, sword back after", sawAxe && ent(0).eq.Mainhand.typeId === "minecraft:diamond_sword");
ok("work ended by itself", S.every((s) => !s.work) && !G.entities.some((e) => e.typeId === "sl:work_marker"), player.msgs.at(-1));
ok("wood in the System Inventory", vault().oak_log === 16, JSON.stringify(vault()));
ok("archer has its bow again", ent(1).eq.Mainhand?.typeId === "minecraft:bow");

// 2 buried ores (one weak shadow alone can't do diamonds), lava next to one
set(3, 57, 9, "diamond_ore"); set(10, 58, 3, "iron_ore"); set(-8, 57, -3, "iron_ore"); set(-8, 57, -4, "lava");
work.startWork(player, ["s2"], "ORE");
await run(1500);
ok("wolf F: iron yes, diamond no, lava avoided", vault().raw_iron === 1 && count("diamond_ore") === 1 && blocks.get(K(-8, 57, -3)).id.endsWith("iron_ore"), `${JSON.stringify(vault())} ${player.msgs.at(-1)}`);
work.startWork(player, ["s0", "s3"], "ORE");
await run(2000);
ok("strong shadows: diamond", vault().diamond === 1, JSON.stringify(vault()));

// 3 farm
for (let x = 5; x < 9; x++) for (let z = -5; z < -1; z++) { set(x, 63, z, "farmland"); set(x, 64, z, "wheat", { growth: x < 7 ? 7 : 3 }); }
work.startWork(player, ["s0", "s1"], "FARM");
await run(900);
work.stopAll(player); await run(20);
ok("ripe wheat harvested and replanted", vault().wheat === 8 && vault().wheat_seeds === 8 && count("wheat") === 16 && [...blocks.values()].filter((b) => b.st.growth === 0).length === 8, JSON.stringify(vault()));

// 4 loot into the bag
D.haulTo = "BAG";
dim.spawnItem(new ItemStack("minecraft:gold_ingot", 12), { x: 9.5, y: 64, z: 1.5 });
dim.spawnItem(Object.assign(new ItemStack("minecraft:iron_pickaxe", 1), { nameTag: "Old Pick" }), { x: -7.5, y: 64, z: -2.5 });
work.startWork(player, ["s1"], "LOOT");
await run(700);
work.stopAll(player); await run(20);
ok("items picked up", player.inv.all().some((i) => i.typeId.endsWith("gold_ingot") && i.amount === 12) && player.inv.all().some((i) => i.nameTag === "Old Pick"), player.inv.all().map((i) => i.typeId).join());

// 5 stone / one block type, defending, leaving
work.startWork(player, ["s3"], "TARGET", "minecraft:grass_block");
await run(200);
ok("target block gathered", Object.keys(D.haul).length || player.inv.all().some((i) => i.typeId.endsWith(":dirt")));
const foe = entity("minecraft:zombie", { x: 3, y: 64, z: 3 }); ent(3).target = foe; await run(20);
ok("fights when attacked", ent(3).props["sl:work"] === 0); foe.remove(); ent(3).target = undefined;
await run(80); ok("then works again", !!S[3].work && G.entities.some((e) => e.typeId === "sl:work_marker"));
// the owner gets into a fight: work stops at once and everybody defends
const hurt = (hurtEntity, damagingEntity) => G.subs.entityHurt.forEach((f) => f({ hurtEntity, damage: 2, damageSource: { damagingEntity, cause: "entityAttack" } }));
for (const [name, a, b] of [["owner is hit", () => player, (z) => z], ["owner hits a monster", (z) => z, () => player]]) {
  tree(14, 14, 5); tree(-14, 14, 5); work.startWork(player, ["s0", "s3"], "WOOD"); await run(60);
  const z2 = entity("minecraft:zombie", { x: 2, y: 64, z: 2 });
  hurt(a(z2), b(z2)); const now = !S[0].work && !S[3].work; await run(4);
  ok(`${name}: work cancelled, shadows defend`, now && [0, 3].every((i) => ent(i).target === z2 && d2(ent(i).location, player.location) < 70) && ent(0).eq.Mainhand.typeId === "minecraft:diamond_sword" && !G.entities.some((e) => e.typeId === "sl:work_marker" && e.isValid));
  z2.remove(); for (const i of [0, 3]) ent(i).target = undefined; await run(5);
}
tree(14, 14, 5); work.startWork(player, ["s0"], "WOOD"); await run(30);
hurt(ent(0), entity("minecraft:zombie", { x: 9, y: 64, z: 9 })); hurt(player, undefined);
ok("other damage does not cancel the work", !!S[0].work); work.stopAll(player); await run(5);
// one tree after the other, each time the closest one: no running back to the owner
for (const [x, z] of [[6, 0], [11, 0], [-7, 0], [-12, 0]]) tree(x, z, 5);
ent(0).location = { x: 3.5, y: 64, z: 0.5 }; ent(0).target = undefined; work.startWork(player, ["s0"], "WOOD");
let turns = 0, side = 0;
await run(1200, () => { const x = Math.sign(Math.trunc(ent(0).location.x / 4)); if (x && x !== side) { if (side) turns++; side = x; } });
ok("no running back and forth", turns <= 1 && !S[0].work, `side changes ${turns}`);
work.startWork(player, ["s3"], "TARGET", "minecraft:grass_block"); await run(20);
player.location = { x: 80.5, y: 64, z: 0.5 }; await run(120);
ok("comes back when the owner leaves", !S[3].work && d2(ent(3).location, player.location) < 30);

// 6 healing, food, tools kept through dismissal
for (const i of [0, 1, 2, 3]) ent(i).hp = 10 + i * 5;
const mp = D.mp, r = healAll(player);
ok("heal all", r.healed === 4 && [0, 1, 2, 3].every((i) => ent(i).hp === 40) && D.mp < mp, `${mp} > ${D.mp} MP`);
player.inv.setItem(5, new ItemStack("minecraft:rotten_flesh", 20)); ent(0).hp = 20;
give(player, S[0], 5); ok("eats only what it needs", ent(0).hp === 40 && player.inv.getItem(5).amount === 17);
give(player, S[0], 5); ok("rest goes to the pouch", S[0].food?.count === 17 && !player.inv.getItem(5));
tree(85, 5, 5); work.startWork(player, ["s0"], "WOOD"); await run(60);
await army.dismiss(player, "s0"); await run(30); const err0 = await army.summon(player, S[0], { free: true }); if (err0) console.log(err0);
ok("sword survives dismissal during work", ent(0)?.eq.Mainhand?.typeId === "minecraft:diamond_sword" && S[0].stow === undefined && !!S[0].tools.axe, `${ent(0)?.eq.Mainhand?.typeId} ${JSON.stringify(S[0].stow)} ${JSON.stringify(S[0].tools)}`);
console.log(`shadow steps used: ${steps}; slowest tick of all scripts: ${slowest.toFixed(1)} ms (mock world)`);
process.exit(bad ? 1 : 0);
