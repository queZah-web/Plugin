// Walks the new seabed: biomes, landmarks, guards, fumes, chart.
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
  const wrong = new Set();
  for (const spec of Object.values(SITES)) for (const [, , , id, st] of spec.plan(Math.random)) try { BlockPermutation.resolve(id.includes(":") ? id : `minecraft:${id}`, st); } catch { wrong.add(id); }
  check("every block in the plans exists", wrong.size === 0, [...wrong].join());
  // one walker per square, so the three go up side by side
  const seen = {};
  // seeds above 1000 send one walker after another, the way a lone player meets them
  const squares = [[1, 0], [0, 1], [-1, 0]], solo = Number(world.seed) > 1000 && Number(world.seed) !== 2024;
  const scout = async ([gx, gz], i) => {
    const home = { x: m.x + gx * (SITE.grid / 2 - 10), y: 200, z: m.z + gz * (SITE.grid / 2 - 10) };
    const q = spawnSimulatedPlayer({ dimension: dim, ...home }, `Scout${i}`, GameMode.Creative);
    const t0 = system.currentTick;
    for (let n = 0; n < 220 && !sites.site(gx, gz); n++) { await sleep(10); if (q.location.y < 150) q.teleport(home); }
    const s = sites.site(gx, gz), kind = sites.kindAt(gx, gz);
    check(`${kind} goes up`, s && !s.none, `${JSON.stringify(s)} ${system.currentTick - t0}t`);
    if (s && !s.none) seen[kind] = [s, gx, gz];
    q.disconnect();
  };
  if (solo) for (const [i, g] of squares.entries()) await scout(g, i); else await Promise.all(squares.map(scout));
  for (const [kind, [s0, gx, gz]] of Object.entries(seen)) {
    const spec = SITES[kind], at = ([l, h, w]) => ({ x: Math.floor(s0.x + (s0.ax ? l : w)), y: s0.y + h, z: Math.floor(s0.z + (s0.ax ? w : l)) });
    const mid = { x: s0.x, y: s0.y + 10, z: s0.z };
    await world.tickingAreaManager.createTickingArea(`see_${kind}`, { dimension: dim, from: { x: s0.x - 40, y: 0, z: s0.z - 40 }, to: { x: s0.x + 40, y: 0, z: s0.z + 40 } });
    p.teleport({ x: s0.x + 0.5, y: s0.y + 45, z: s0.z + 0.5 }); 
    for (let i = 0; i < 20; i++) { await sleep(10); if (i > 6 && dim.getEntities({ families: ["hollow_guard"], location: mid, maxDistance: 60 }).length >= spec.guards.length) break; }
    const boxes = spec.loot.filter((q) => dim.getBlock(at(q))?.typeId === `hollow:${q[3]}`).length;
    const men = dim.getEntities({ families: ["hollow_guard"], location: mid, maxDistance: 60 });
    check(`${kind} stocked and manned`, boxes === spec.loot.length && men.length === spec.guards.length, `loot=${boxes}/${spec.loot.length} men=${men.length}/${spec.guards.length} ${men.map((e) => `${e.typeId.slice(7)}@${Math.round(e.location.y - s0.y)}`)}`);
    // a man down stays down for a while, then the post is filled again
    const man = men[0], fell = man.location; man.kill(); await sleep(50);
    const live = sites.site(gx, gz), gone = live.men.findIndex((x) => x > now());
    const drops = dim.getEntities({ type: "minecraft:item", location: fell, maxDistance: 4 }).length;
    sites.tend(dim, live);
    const left = dim.getEntities({ families: ["hollow_guard"], location: mid, maxDistance: 60 }).length;
    check(`${kind} guard falls and drops`, gone >= 0 && drops > 0 && left === men.length - 1, `gone=${gone} drops=${drops} left=${left}`);
    p.teleport({ x: s0.x + 0.5, y: s0.y + 60, z: s0.z + 0.5 }); // nobody reappears in front of a player
    if (gone >= 0) live.men[gone] = 1;
    sites.tend(dim, live); await sleep(5);
    check(`${kind} post refilled once`, dim.getEntities({ families: ["hollow_guard"], location: mid, maxDistance: 60 }).length === men.length);
    if (spec.breaker) check("drydock has a breaker", dim.getEntities({ type: "hollow:breaker", location: at(spec.breaker), maxDistance: 3 }).length === 1);
    check(`${kind} is off limits`, sites.landmarkNear(s0, 34) && !!sites.inSite({ x: s0.x, y: s0.y + 2, z: s0.z }) && !sites.inSite({ x: s0.x + 60, y: s0.y, z: s0.z }));
    if (spec.fumes) {
      p.setGameMode(GameMode.Survival); p.teleport({ x: s0.x + 0.5, y: s0.y + 21, z: s0.z + 0.5 }); // on top of the stack
      const eq = p.getComponent("minecraft:equippable"), d0 = fumes.doseOf(p); for (let i = 0; i < 5; i++) fumes.breathe(p);
      const bare = fumes.doseOf(p) - d0;
      for (const [slot, id] of [["Head", "helm"], ["Chest", "plate"], ["Legs", "greaves"], ["Feet", "boots"]]) eq.setEquipment(EquipmentSlot[slot], new ItemStack(`hollow:diver_${id}`));
      const d1 = fumes.doseOf(p); for (let i = 0; i < 5; i++) fumes.breathe(p);
      const clad = fumes.doseOf(p) - d1;
      check("fumes build up, diver's gear holds", bare >= 5 * FUMES.gain * 0.99 && clad < bare * 0.15, `bare=${bare} clad=${clad}`);
      // strongbox: no seal, then a seal
      const i = spec.loot.findIndex((q) => q[3] === "strongbox"), b = at(spec.loot[i]), bag = inventoryOf(p);
      p.addEffect("resistance", 400, { amplifier: 255 }); bag.clearAll();
      p.teleport({ x: b.x - 1.5, y: b.y, z: b.z + 0.5 }, { facingLocation: b }); await sleep(5);
      p.interactWithBlock(b, "Up"); await sleep(5);
      const shut = dim.getBlock(b).typeId === "hollow:strongbox";
      bag.setItem(0, new ItemStack("hollow:harbour_seal", 1)); p.selectedSlotIndex = 0; await sleep(3);
      p.interactWithBlock(b, "Up"); await sleep(5);
      check("strongbox wants a seal", shut && dim.getBlock(b).isAir && count(bag, "hollow:harbour_seal") === 0, `shut=${shut} now=${dim.getBlock(b).typeId}`);
      const floor = { x: b.x, y: s0.y, z: b.z }; p.breakBlock(floor); await sleep(60); p.stopBreakingBlock();
      check("site cannot be dug up", !dim.getBlock(floor).isAir);
      const list = chart.entries(p.location);
      check("chart lists it", list.some((e) => e.key === kind) && chart.bearing({ x: 0, z: 0 }, { x: 5, z: 5 }) === "se" && chart.bearing({ x: 0, z: 0 }, { x: -9, z: 0 }) === "w", JSON.stringify(list.map((e) => [e.key, Math.round(e.d)])));
      eq.setEquipment(EquipmentSlot.Head); eq.setEquipment(EquipmentSlot.Chest); eq.setEquipment(EquipmentSlot.Legs); eq.setEquipment(EquipmentSlot.Feet); p.setGameMode(GameMode.Creative);
    }
  }

}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
