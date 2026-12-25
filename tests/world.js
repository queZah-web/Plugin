// Runs inside a real Bedrock server with a simulated player. See tests/run.sh
import "./main.js";
import { world, system, ItemStack, GameMode, EquipmentSlot } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { NODES, RECIPES, SALVAGE, LOOT } from "./data.js";
import * as craft from "./craft.js";
import { crush } from "./breaker.js";
import { site } from "./wreck.js";
import { pastEdge, setMapHalf } from "./edge.js";
import { count, give, inventoryOf, load, take } from "./util.js";
import { groundAt } from "./scatter.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n);

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation();
  await world.tickingAreaManager.createTickingArea("t", { dimension: dim, from: { x: sp.x - 60, y: 0, z: sp.z - 60 }, to: { x: sp.x + 60, y: 0, z: sp.z + 60 } });
  // data sanity: every id resolves
  for (const r of RECIPES) { new ItemStack(r.out); Object.keys(r.need).forEach((i) => new ItemStack(i)); }
  for (const [k, v] of Object.entries(SALVAGE)) { new ItemStack(k); Object.keys(v).forEach((i) => new ItemStack(i)); }
  for (const l of Object.values(LOOT)) for (const e of [...l.always, ...l.pool]) new ItemStack(`hollow:${e[0]}`);
  check("ids resolve", true);

  const top = groundAt(dim, sp.x, sp.z) ?? dim.getTopmostBlock({ x: sp.x, z: sp.z });
  const p = spawnSimulatedPlayer({ dimension: dim, x: sp.x + 0.5, y: top.y + 1, z: sp.z + 0.5 }, "Salvor", GameMode.Survival);
  await sleep(40);
  const bag = inventoryOf(p);
  check("starter kit", count(bag, "hollow:logbook") === 1 && count(bag, "hollow:shale_hatchet") === 1);

  // scatter
  await sleep(100);
  const found = {};
  for (const id of world.getDynamicPropertyIds().filter((i) => i.startsWith("hollow:c:"))) for (const s of load(world, id, [])) found[Array.isArray(s) ? "standing" : "empty"] = (found[Array.isArray(s) ? "standing" : "empty"] ?? 0) + 1;
  check("scatter places slots", found.standing > 10, JSON.stringify(found));

  // wreck
  for (let i = 0; i < 60 && !site(0, 0); i++) await sleep(20);
  const w = site(0, 0);
  check("first wreck", w && !w.none, JSON.stringify(w));
  if (w && !w.none) {
    p.teleport({ x: w.x + 0.5, y: w.y + 25, z: w.z + 0.5 });
    p.addEffect("slow_falling", 2000);
    await sleep(100);
    const n = {};
    for (let x = -18; x <= 18; x++) for (let z = -18; z <= 18; z++) for (let y = 0; y <= 14; y++) { const b = dim.getBlock({ x: w.x + x, y: w.y + y, z: w.z + z }); if (b) n[b.typeId] = (n[b.typeId] ?? 0) + 1; }
    const br = dim.getEntities({ type: "hollow:breaker", location: { x: w.x, y: w.y, z: w.z }, maxDistance: 12 });
    check("wreck stocked", n["hollow:locker"] >= 2 && (n["hollow:drum"] ?? 0) >= 4 && br.length === 1, `lockers=${n["hollow:locker"]} drums=${n["hollow:drum"]} breakers=${br.length} copper=${n["minecraft:waxed_weathered_copper"]}`);
    check("wreck is dry and clear", !(n["minecraft:water"] > 300) && dim.getBlock({ x: w.x, y: w.y + 7, z: w.z })?.isAir, `water=${n["minecraft:water"] ?? 0}`);
    check("ladder holds", n["minecraft:ladder"] === 5, `${n["minecraft:ladder"]}`);
    // slice dump, used to look at the hull offline
    const rows = [];
    for (let y = -2; y <= 12; y++) for (let z = -18; z <= 18; z++) { let s = ""; for (let x = -18; x <= 18; x++) { const id = dim.getBlock({ x: w.x + x, y: w.y + y, z: w.z + z })?.typeId ?? "minecraft:air"; let i = ids.indexOf(id); if (i < 0) i = ids.push(id) - 1; s += String.fromCharCode(48 + i); } rows.push(s); }
    for (let i = 0; i < rows.length; i += 37) console.warn(`[MAP] ${rows.slice(i, i + 37).join("|")}`);
    console.warn(`[IDS] ${JSON.stringify(ids)}`);
  }

  // edge
  setMapHalf(200);
  p.teleport({ x: sp.x + 230, y: 200, z: sp.z });
  p.addEffect("slow_falling", 2000);
  await sleep(5);
  const hp = p.getComponent("health").currentValue;
  await sleep(50);
  check("storm hurts past the edge", pastEdge({ x: sp.x + 230, z: sp.z }) === 30 && (!p.isValid || p.getComponent("health").currentValue < hp), `${hp} -> ${p.isValid && p.getComponent("health").currentValue}`);
  setMapHalf(1600);
}
const ids = ["minecraft:air"];
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
