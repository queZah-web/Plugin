// Runs the real UI scripts against a mocked @minecraft/server and records every form,
// action bar and title they produce:  node tools/preview/dump.mjs out.json
import { register } from "node:module";
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const mock = `
const any = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any(), apply: () => any(), construct: () => any() });
const sig = new Proxy({}, { get: () => ({ subscribe: (f) => f, unsubscribe() {} }) });
globalThis.__int = [];
export const system = { currentTick: 1000, run() {}, runTimeout() { return 1; }, runInterval(f, n) { globalThis.__int.push([f, n]); return 1; }, runJob() {}, clearRun() {}, waitTicks: async () => {}, beforeEvents: sig, afterEvents: sig };
const dyn = new Map();
export const world = { beforeEvents: sig, afterEvents: sig, getAllPlayers: () => globalThis.__players ?? [], getPlayers: () => globalThis.__players ?? [], getDimension: () => any(), getEntity: () => undefined,
  getDynamicProperty: (k) => dyn.get(k), setDynamicProperty: (k, v) => dyn.set(k, v), getDynamicPropertyIds: () => [...dyn.keys()], sendMessage() {}, structureManager: { get() {}, place() {}, delete() {}, createFromWorld() {} }, getAbsoluteTime: () => 0, getTimeOfDay: () => 0 };
export class Player {} export class Entity {}
export class ItemStack { constructor(id, n = 1) { this.typeId = id; this.amount = n; this.maxAmount = 64; this.lockMode = "none"; this.localizationKey = id.split(":")[1].replace(/_/g, " "); }
  getLore() { return []; } hasComponent(c) { return c === "minecraft:food" && /beef|bread|apple/.test(this.typeId); } getComponent(c) { return c.includes("durab") && /sword|pick|helmet|fang/.test(this.typeId) ? { maxDurability: 250, damage: 33 } : undefined; } clone() { return this; } }
export const ItemLockMode = { none: "none", inventory: "inventory", slot: "slot" };
`;
const ENUMS = ["EntityDamageCause", "GameMode", "EquipmentSlot", "BlockPermutation", "BlockVolume", "StructureSaveMode", "StructureRotation", "StructureMirrorAxis", "MolangVariableMap", "CommandPermissionLevel",
  "CustomCommandParamType", "CustomCommandStatus", "EntityComponentTypes", "EnchantmentTypes", "Direction", "ItemComponentTypes", "BlockTypes", "ItemTypes", "EntityTypes", "DimensionTypes", "Structure", "InputButton", "ButtonState", "TicksPerSecond", "EntityInitializationCause", "CommandError", "LocationInUnloadedChunkError", "LocationOutOfWorldBoundariesError", "InvalidEntityError", "Container", "Block", "Dimension", "EffectTypes", "HudElement", "HudVisibility", "PlayerPermissionLevel", "Difficulty", "GameRule", "WeatherType", "TimeOfDay", "ScriptEventSource"];
const uiMock = `
export const FormCancelationReason = { UserBusy: "UserBusy", UserClosed: "UserClosed" };
const fin = async (f) => { globalThis.__forms.push(f); return globalThis.__answer ? globalThis.__answer(f) : { canceled: true }; };
export class ActionFormData { constructor() { this.f = { type: "action", buttons: [] }; } title(t) { this.f.title = t; return this; } body(b) { this.f.body = b; return this; }
  button(text, icon) { this.f.buttons.push({ text, icon }); return this; } show() { return fin(this.f); } }
export class ModalFormData { constructor() { this.f = { type: "modal", items: [] }; } title(t) { this.f.title = t; return this; } submitButton(t) { this.f.submit = t; return this; }
  dropdown(l, o, x) { this.f.items.push({ k: "dropdown", l, o, v: x?.defaultValueIndex ?? 0 }); return this; } slider(l, a, b, x) { this.f.items.push({ k: "slider", l, a, b, v: x?.defaultValue ?? a }); return this; }
  textField(l, p, x) { this.f.items.push({ k: "text", l, p, v: x?.defaultValue ?? "" }); return this; } toggle(l, x) { this.f.items.push({ k: "toggle", l, v: x?.defaultValue ?? false }); return this; } show() { return fin(this.f); } }
export class MessageFormData { show() { throw new Error("vanilla message form used"); } }
`;
const enumSrc = ENUMS.map((n) => `export const ${n} = new Proxy(class {}, { get: (t, k) => k === "prototype" ? t.prototype : String(k) });`).join("\n");
const hooks = `export async function resolve(s, c, n) {
  if (s === "@minecraft/server") return { url: "mock:server", shortCircuit: true, format: "module" };
  if (s === "@minecraft/server-ui") return { url: "mock:ui", shortCircuit: true, format: "module" };
  return n(s, c); }
export async function load(u, c, n) {
  if (u === "mock:server") return { format: "module", shortCircuit: true, source: ${JSON.stringify(mock + enumSrc)} };
  if (u === "mock:ui") return { format: "module", shortCircuit: true, source: ${JSON.stringify(uiMock)} };
  if (u.startsWith("file:")) { const r = await n(u, { ...c, format: "module" }); return r; }
  return n(u, c); }`;
register("data:text/javascript," + encodeURIComponent(hooks));

globalThis.__forms = [];
const BP = new URL("../../SoloLeveling_BP/scripts/", import.meta.url).href;
const { ItemStack, Player } = await import("@minecraft/server");
await import(BP + "main.js");
const data = await import(BP + "data.js");
const { openSystem } = await import(BP + "ui/screens.js");
const { quickMenu } = await import(BP + "ui/skills_screen.js");
const { chooseJob } = await import(BP + "quests/jobchange.js");
const { armyState } = await import(BP + "ui/army_screen.js");
const { notify } = await import(BP + "ui/notice.js");
const { gates } = await import(BP + "gates/gates.js");
const { shownGate } = await import(BP + "ui/gate_screen.js");
const guild = await import(BP + "social/guild.js");
const { DAILY_TASKS, today } = await import(BP + "quests/daily.js");

function container(size, items) {
  const s = Array.from({ length: size }, (_, i) => items[i] && new ItemStack(...items[i]));
  return { size, getItem: (i) => s[i], setItem: (i, v) => (s[i] = v), addItem() {}, getSlot: (i) => s[i], get emptySlotsCount() { return s.filter((x) => !x).length; }, clearAll() {} };
}
const LOOT = [["minecraft:diamond_sword"], ["minecraft:iron_ingot", 64], ["minecraft:bread", 12], ["minecraft:rotten_flesh", 47], ["sl:kasaka_fang"], ["minecraft:diamond", 9], ["sl:healing_elixir", 3], ["minecraft:bone", 64],
  ["sl:system_gem"], ["minecraft:cooked_beef", 32], ["minecraft:oak_log", 64], ["minecraft:totem_of_undying"], ["sl:mana_crystal", 5], ["minecraft:emerald", 21], ["minecraft:ender_pearl", 16], ["sl:demon_core"], ["minecraft:iron_helmet"], ["sl:random_box", 2]];
function player(name, over) {
  const bag = container(36, LOOT);
  const p = Object.assign(new Player(), {
    selectedSlotIndex: 0, getBlockFromViewDirection: () => ({ block: { typeId: "minecraft:sand" } }),
    id: name, name, typeId: "minecraft:player", isValid: true, isSneaking: false, location: { x: 10, y: 64, z: 10 }, dimension: { id: "minecraft:overworld", heightRange: { min: -64, max: 320 }, getBlock: () => undefined, getEntities: () => [], getPlayers: () => [], spawnItem() {}, spawnEntity: (t) => t.startsWith("sl:shadow_") ? ghost(t) : ({ getComponent: () => ({ container: container(54, LOOT.slice(0, 14)) }), isValid: true, addTag() {}, remove() {} }) },
    getComponent: (c) => (c.includes("health") ? { currentValue: over.hp ?? 20, effectiveMax: over.hpMax ?? 20, setCurrentValue() {} } : c.includes("inventory") ? { container: bag } : undefined),
    getDynamicProperty: () => JSON.stringify(over), setDynamicProperty() {}, getEffect() {}, addEffect() {}, removeEffect() {}, playSound() {}, sendMessage() {}, teleport() {}, hasTag: () => false, getTags: () => [], addTag() {}, removeTag() {}, getGameMode: () => "Survival",
    onScreenDisplay: { setActionBar: (t) => out.bars.push([name, t]), setTitle: (t, o) => out.titles.push([t, o?.subtitle ?? ""]) },
  });
  return p;
}
let ghosts = 0;
const ghost = (typeId) => ({ id: "g" + ++ghosts, typeId, isValid: true, location: { x: 10, y: 64, z: 10 }, dimension: { id: "minecraft:overworld", spawnParticle() {}, playSound() {} }, addTag() {}, getTags: () => [], hasTag: () => false, triggerEvent() {}, setProperty() {}, playAnimation() {}, teleport() {}, remove() {},
  getEffect() {}, addEffect() {}, removeEffect() {}, getComponent: (c) => (c.includes("health") ? { currentValue: 31, effectiveMax: 48, setCurrentValue() {} } : undefined) });
const out = { forms: [], bars: [], titles: [], errors: [] };
const TYPES = ["wither_skeleton", "warden", "ravager", "iron_golem", "zombie", "skeleton", "wolf", "orc", "ice_elf", "creeper", "spider"];
const NAMES = ["Igris", "Beru", "Tank", "Iron", "Shadow Zombie", "Shadow Archer", "Shadow Wolf", "Shadow Orc", "Shadow Ice Elf", "Shadow Creeper", "Shadow Spider"];
const pro = { level: 104, xp: 65210, points: 15, str: 88, agi: 70, vit: 64, int: 95, per: 41, mp: 713, fatigue: 34, kills: 4821, gold: 15230, job: "Shadow Monarch", titleId: "commander", titles: ["commander", "wolf_slayer", "monarch", "adversity"], hp: 71, hpMax: 92, gatesCleared: 14,
  skillSlots: ["sprint", "dagger_rush", "shadow_exchange", "monarchs_domain"], tk: { beast: 50, insect: 40 },
  shadows: TYPES.map((t, i) => ({ id: "s" + i, type: t, name: NAMES[i], grade: Math.max(0, 5 - i), base: 0, level: 60 - i * 5, xp: 500, kills: 120 - i * 9, deadUntil: 0, sp: { hp: 12, atk: 9 }, ...(i === 1 || i === 4 ? { tools: { axe: { id: "minecraft:iron_axe" }, pickaxe: { id: "minecraft:diamond_pickaxe" }, hoe: { id: "minecraft:iron_hoe" } } } : {}), ...(i === 1 ? { food: { id: "minecraft:cooked_beef", count: 20 }, totem: 1 } : {}) })),
  daily: { day: today(), sneak: 100, jump: 63, dist: 1240, kills: 20, claimed: false } };
const jin = player("SungJinWoo", pro), noob = player("LongPlayerName99", {});
const hunter = player("ChaHaeIn", { level: 42, points: 0, job: "None", jobPending: true, mp: 40, int: 30, daily: { day: today(), sneak: 100, jump: 100, dist: 2000, kills: 20, claimed: false }, skillSlots: ["sprint", null, "stealth", null] });
globalThis.__players = [jin, noob, hunter];

async function shot(name, fn, answer) {
  globalThis.__forms.length = 0;
  globalThis.__answer = answer;
  const warn = console.warn;
  console.warn = (m) => out.errors.push(`${name}: ${m}`);
  try { await fn(); } catch (e) { out.errors.push(`${name}: ${e.stack}`); }
  console.warn = warn;
  globalThis.__forms.forEach((f, i) => out.forms.push({ name: i ? `${name}_${i + 1}` : name, ...f }));
}
/** Press the button whose text contains t (once), then close. */
const pressing = (...ts) => { const q = [...ts]; return (f) => { if (!q.length || f.type !== "action") return { canceled: true }; const i = typeof q[0] === "number" ? q[0] : f.buttons.findIndex((b) => b.text.includes(q[0])); if (i < 0) out.errors.push(`no button "${q[0]}" in ${f.title}`); q.shift(); return { canceled: false, selection: i }; }; };

const ranks = await import(BP + "gates/ranks.js");
for (let i = 0; i < 5; i++) gates.set("g" + i, { id: "g" + i, rank: Math.min(i + 1, ranks.GATE_RANKS.length - 1), red: i === 3, loc: { x: 200 * i + 80, y: 70, z: -300 + 90 * i }, dim: "minecraft:overworld", grounded: true, until: Date.now() + 40 * 60000, expires: Date.now() + 40 * 60000, born: Date.now(), openedAt: Date.now(), color: "blue" });
shownGate.set(jin.id, "g3");

for (const [who, p] of [["pro", jin], ["new", noob], ["mid", hunter]])
  for (const s of ["profile", "inventory", "shadows", "skills", "quests", "settings", "job", "titles", "association", "guildrank", "party", "guild", "gates", "shop", ...(who === "pro" ? ["gate"] : [])]) await shot(`${who}_${s}`, () => openSystem(p, s));
data.getData(jin).gold = 90000;
try { guild.createGuild(jin, "Ahjin Guild", "AHJ"); } catch (e) { out.errors.push("guild " + e); }
await shot("pro_guild_member", () => openSystem(jin, "guild"));
await shot("pro_disband", () => openSystem(jin, "guild"), pressing("Disband"));
await shot("pro_deposit", () => openSystem(jin, "guild"), pressing("DEPOSIT"));
await shot("pro_notice", () => openSystem(jin, "guild"), pressing("notice"));
await shot("pro_vault_sel", () => openSystem(jin, "inventory"), pressing(20));
await shot("pro_bag", () => openSystem(jin, "inventory"), pressing(8, 21));
await shot("pro_sell", () => openSystem(jin, "shop"), pressing(14));
await shot("pro_skill_sel", () => openSystem(jin, "skills"), pressing(25));
await shot("pro_equip", () => openSystem(jin, "skills"), pressing(33));
await shot("pro_points", () => openSystem(jin, "profile"), pressing(15));
await shot("pro_attack", () => openSystem(jin, "shadows"), pressing(33));
await shot("pro_hunt", () => openSystem(jin, "shadows"), (f) => f.type === "action" && globalThis.__forms.length < 2 ? { canceled: false, selection: 33 } : f.type === "modal" && f.items.length === 1 ? { canceled: false, formValues: [3] } : { canceled: true });
for (const i of [1, 4, 9]) { armyState.set(jin.id, { page: 0, selected: "s" + i, confirm: false, bagSel: i === 4 ? 0 : -1 }); await shot(`pro_shadow${i}`, () => openSystem(jin, "shadow")); }
const army = await import(BP + "army/army.js"), work = await import(BP + "army/work.js"), { workMenu, shadowMenu } = await import(BP + "ui/work_screen.js");
for (const i of [0, 1, 4]) { const err = await army.summon(jin, data.getData(jin).shadows[i], { free: true }); if (err) out.errors.push(err); }
work.startWork(jin, ["s4"], "WOOD");
data.getData(jin).haul = { "minecraft:oak_log": 64, "minecraft:raw_iron": 23, "minecraft:cobblestone": 210, "minecraft:coal": 17, "minecraft:diamond": 3 };
await shot("pro_army_live", () => openSystem(jin, "shadows"));
await shot("pro_shadow_live", () => openSystem(jin, "shadow"));
armyState.get(jin.id).selected = "s4"; armyState.get(jin.id).bagSel = 16;
await shot("pro_shadow_work", () => openSystem(jin, "shadow"));
await shot("pro_work", () => workMenu(jin)); await shot("pro_work_one", () => workMenu(jin, data.getData(jin).shadows[4])); await shot("pro_touch", () => shadowMenu(jin, data.getData(jin).shadows[1]));
armyState.get(jin.id).selected = "s4";
await shot("pro_shadow_stats", () => openSystem(jin, "shadow"), pressing(30));
await shot("pro_rankup", () => openSystem(jin, "shadow"), pressing(80));
await shot("pro_quick", () => quickMenu(jin)); await shot("mid_quick", () => quickMenu(hunter));
await shot("mid_job_pick", () => chooseJob(hunter)); await shot("mid_job_confirm", () => chooseJob(hunter), pressing("Assassin"));
await shot("noob_found", () => openSystem(noob, "guild"), pressing("FOUND"));

out.bars.length = 0;
for (const [f, n] of globalThis.__int) if (n === 20) { try { f(); } catch {} }
notify(jin, "§bLEVEL UP!", { subtitle: "§fLevel §e105 §7| §cNational Level" });
notify(jin, "§6§lQUEST COMPLETE", { subtitle: "§fYou have earned the right to a Job" });
notify(jin, "§c§lTHE BOSS GATE IS OPEN", { subtitle: "§7The Blood-Red Commander Igris awaits in the deepest hall" });
notify(jin, " ", { subtitle: "§cWAVE 2/3 §7- the knights awaken" });
// Classic mode: every screen must still work as a plain list.
data.getData(jin).customUi = false;
for (const s of ["profile", "inventory", "shadows", "skills", "quests", "gates", "shop", "shadow", "titles", "settings"]) await shot(`classic_${s}`, () => openSystem(jin, s));
await shot("classic_quick", () => quickMenu(jin));
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.forms.length, "forms,", out.bars.length, "action bars,", out.titles.length, "titles");
for (const e of out.errors) console.log("ERROR", e);
process.exit(0);
