// The generated seabed, its guards in a fight, and dry kelp.
import "./main.js";
import { world, system, ItemStack, GameMode, EquipmentSlot, BlockPermutation } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { SITES } from "./plans.js";
import * as sites from "./sites.js";
import * as fumes from "./fumes.js";
import * as chart from "./chart.js";
import * as arms from "./arms.js";
import { SITE, FUMES } from "./config.js";
import { mapCentre } from "./edge.js";
import { count, inventoryOf, now } from "./util.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n);

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation(), m = mapCentre();
  world.gameRules.doMobSpawning = false;
  const p = spawnSimulatedPlayer({ dimension: dim, x: sp.x + 0.5, y: 200, z: sp.z + 0.5 }, "Walker", GameMode.Creative);
  await sleep(20);
  p.addEffect("resistance", 20000, { amplifier: 1 }); p.addEffect("slow_falling", 20000);
  // the ground, sampled around spawn
  const area = "seabed"; const n = {}, tops = {}; let water = 0, tot = 0;
  await world.tickingAreaManager.createTickingArea(area, { dimension: dim, from: { x: sp.x - 60, y: 0, z: sp.z - 60 }, to: { x: sp.x + 60, y: 0, z: sp.z + 60 } });
  for (let x = -56; x <= 56; x += 4) for (let z = -56; z <= 56; z += 4) {
    const b = dim.getTopmostBlock({ x: sp.x + x, z: sp.z + z }); if (!b) continue; tot++;
    const id = dim.getBiome({ x: b.x, y: b.y + 1, z: b.z }).id; n[id] = (n[id] ?? 0) + 1; tops[b.typeId] = (tops[b.typeId] ?? 0) + 1;
    if (b.above()?.isLiquid) water++;
  }
  world.tickingAreaManager.removeTickingArea(area);
  check("the seabed is ours", Object.keys(n).every((k) => k.startsWith("hollow:") || k.endsWith("_caves")) && water < tot * 0.03, `${JSON.stringify(n)} water=${water}/${tot}`);
  check("ground blocks generate", (tops["hollow:silt"] ?? 0) + (tops["hollow:salt_crust"] ?? 0) + (tops["minecraft:tuff"] ?? 0) + (tops["hollow:kelp_stalk"] ?? 0) > tot * 0.4, JSON.stringify(tops));

  // a fight on a bare platform
  const X = Math.floor(sp.x), Z = Math.floor(sp.z), Y = 220;
  p.teleport({ x: X + 0.5, y: Y + 1, z: Z + 0.5 }); await sleep(60);
  dim.fillBlocks(new (await import("@minecraft/server")).BlockVolume({ x: X - 14, y: Y, z: Z - 14 }, { x: X + 14, y: Y, z: Z + 14 }), "minecraft:smooth_stone");
  p.removeEffect("resistance"); p.removeEffect("slow_falling"); p.setGameMode(GameMode.Survival);
  const hp = p.getComponent("health");
  for (const [kind, dist] of [["deckhand", 5], ["gunner", 11], ["bosun", 4]]) {
    p.teleport({ x: X + 0.5, y: Y + 1, z: Z + 0.5 }); hp.resetToMaxValue(); await sleep(5);
    const e = dim.spawnEntity(`hollow:${kind}`, { x: X + 0.5, y: Y + 1, z: Z + 0.5 + dist });
    let low = hp.currentValue; for (let i = 0; i < 120 && low === hp.effectiveMax; i++) { await sleep(2); low = Math.min(low, hp.currentValue); }
    const max = e.getComponent("health").currentValue; arms.wound(e, 10, p); const hurt = max - e.getComponent("health").currentValue;
    check(`${kind} fights and bleeds`, low < hp.effectiveMax && hurt > 0, `player ${hp.effectiveMax} -> ${low}, took ${hurt}`);
    e.remove(); await sleep(15);
  }
  // kelp comes down in one cut
  for (let i = 1; i <= 4; i++) dim.setBlockPermutation({ x: X + 2, y: Y + i, z: Z }, BlockPermutation.resolve("hollow:kelp_stalk"));
  const bag = inventoryOf(p); bag.clearAll(); p.teleport({ x: X + 0.5, y: Y + 1, z: Z + 0.5 }); hp.resetToMaxValue(); await sleep(5);
  p.breakBlock({ x: X + 2, y: Y + 1, z: Z }); await sleep(20);
  check("kelp falls whole", dim.getBlock({ x: X + 2, y: Y + 4, z: Z }).isAir && count(bag, "hollow:fibre") === 4 && count(bag, "hollow:timber") === 2, `fibre=${count(bag, "hollow:fibre")}`);
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
