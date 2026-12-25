// Guns, fittings and armour, fired by a simulated player on a real server.
import "./main.js";
import { world, system, ItemStack, GameMode, EquipmentSlot } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { GUNS } from "./data.js";
import * as arms from "./arms.js";
import { crush } from "./breaker.js";
import { chip } from "./gather.js";
import { cell } from "./scatter.js";
import { count, give, inventoryOf } from "./util.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n);
const hpOf = (e) => (e.isValid ? e.getComponent("health").currentValue : 0);

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation();
  await world.tickingAreaManager.createTickingArea("t", { dimension: dim, from: { x: sp.x - 40, y: 0, z: sp.z - 40 }, to: { x: sp.x + 40, y: 0, z: sp.z + 40 } });
  const top = dim.getTopmostBlock({ x: sp.x, z: sp.z }), o = { x: Math.floor(sp.x), y: Math.min(250, top.y + 30), z: Math.floor(sp.z) };
  for (let x = -3; x <= 14; x++) for (let z = -3; z <= 3; z++) dim.setBlockType({ x: o.x + x, y: o.y - 1, z: o.z + z }, "minecraft:stone");
  const p = spawnSimulatedPlayer({ dimension: dim, x: o.x + 0.5, y: o.y, z: o.z + 0.5 }, "Salvor", GameMode.Survival);
  await sleep(30);
  const bag = inventoryOf(p);
  const equip = async (id, rounds) => {
    arms.release(p); bag.clearAll(); p.selectedSlotIndex = 0; bag.setItem(0, new ItemStack(id)); await sleep(8);
    const g = bag.getItem(0); g.setDynamicProperty("hollow:mag", rounds); bag.setItem(0, g); await sleep(15);
  };
  const mag = () => arms.magOf(bag.getItem(0));
  let foe;
  const target = async (dist = 6) => {
    if (foe?.isValid) foe.remove();
    foe = dim.spawnEntity("minecraft:iron_golem", { x: o.x + dist + 0.5, y: o.y, z: o.z + 0.5 });
    foe.addEffect("slowness", 9999, { amplifier: 250, showParticles: false });
    await sleep(8); p.lookAtLocation({ ...foe.location, y: foe.location.y + 1.5 }); await sleep(4); // chest, not feet
  };

  // spread stays inside its cone and stays a unit vector
  let worst = 0, unit = true;
  for (let i = 0; i < 2000; i++) {
    const a = Math.random() * 6.28, y = Math.random() * 1.9 - 0.95, f = Math.sqrt(1 - y * y), d = { x: Math.cos(a) * f, y, z: Math.sin(a) * f };
    const v = arms.scatterDir(d, 5);
    unit &&= Math.abs(Math.hypot(v.x, v.y, v.z) - 1) < 1e-6;
    worst = Math.max(worst, Math.acos(Math.min(1, v.x * d.x + v.y * d.y + v.z * d.z)) * 57.2958);
  }
  check("spread cone", unit && worst <= 5.001 && worst > 4, `worst=${worst.toFixed(2)}`);

  for (const id of Object.keys(GUNS)) {
    const g = GUNS[id];
    await equip(id, g.mag);
    await target();
    const hp = hpOf(foe);
    p.useItemInSlot(0); await sleep(30); p.stopUsingItem(); await sleep(14);
    const fired = g.mag - mag(), gun = bag.getItem(0), wear = gun?.getComponent("minecraft:durability")?.damage;
    const want = g.auto ? fired >= 7 && fired <= 11 : fired === 1;
    check(`fire ${id}`, want && wear === fired && hpOf(foe) < hp, `shots=${fired} wear=${wear} dmg=${(hp - hpOf(foe)).toFixed(1)}`);
  }

  // empty -> dry -> reload; hit to reload
  await equip("hollow:rivet_pistol", 0); give(p, "hollow:rivet", 14);
  p.useItemInSlot(0); await sleep(2); p.stopUsingItem(); await sleep(40);
  check("reloads when empty", mag() === 9 && count(bag, "hollow:rivet") === 5, `mag=${mag()} left=${count(bag, "hollow:rivet")}`);
  await equip("hollow:rivet_pistol", 3); give(p, "hollow:rivet", 20);
  if (foe?.isValid) foe.remove();
  p.attack(); await sleep(40);
  check("swing reloads", mag() === 9 && count(bag, "hollow:rivet") === 14, `mag=${mag()} left=${count(bag, "hollow:rivet")}`);
  await equip("hollow:rivet_pistol", 3); give(p, "hollow:rivet", 20);
  arms.startReload(p); await sleep(6); p.selectedSlotIndex = 4; await sleep(40); p.selectedSlotIndex = 0; await sleep(3);
  check("switching cancels reload", mag() === 3 && count(bag, "hollow:rivet") === 20);

  // cover
  await equip("hollow:lineman_rifle", 5); await target();
  for (let y = 0; y < 5; y++) for (let z = -3; z <= 3; z++) dim.setBlockType({ x: o.x + 3, y: o.y + y, z: o.z + z }, "minecraft:stone");
  let hp = hpOf(foe);
  p.useItemInSlot(0); await sleep(3); p.stopUsingItem(); await sleep(12);
  check("walls stop bullets", hpOf(foe) === hp && mag() === 4, `${hp} -> ${hpOf(foe)}`);
  for (let y = 0; y < 5; y++) for (let z = -3; z <= 3; z++) dim.setBlockType({ x: o.x + 3, y: o.y + y, z: o.z + z }, "minecraft:air");
  foe.remove();

  // drum
  const at = { x: o.x + 4, y: o.y, z: o.z };
  dim.setBlockType(at, "hollow:drum"); await sleep(3); p.lookAtBlock(at); await sleep(3);
  for (let i = 0; i < 2; i++) { p.useItemInSlot(0); await sleep(3); p.stopUsingItem(); await sleep(16); }
  const loot = dim.getEntities({ type: "minecraft:item", location: at, maxDistance: 5 }).length;
  check("drum bursts", dim.getBlock(at).isAir && loot > 0, `items=${loot}`);

  // thrown away mid-burst
  await equip("hollow:winch_gun", 26);
  p.useItemInSlot(0); await sleep(10); p.dropSelectedItem(); await sleep(6); p.stopUsingItem(); await sleep(4);
  const g = dim.getEntities({ type: "minecraft:item" }).map((e) => e.getComponent("item").itemStack).find((s) => s.typeId === "hollow:winch_gun") ?? bag.getItem(0);
  check("dropping it keeps the count honest", g && arms.magOf(g) < 26, `mag=${g && arms.magOf(g)}`);

  // fittings
  await equip("hollow:rivet_pistol", 9); give(p, "hollow:deep_drum", 1); give(p, "hollow:muffler", 1); give(p, "hollow:spyglass_sight", 1);
  const e1 = arms.toggleFit(p, "hollow:deep_drum"), e2 = arms.toggleFit(p, "hollow:spyglass_sight"), e3 = arms.toggleFit(p, "hollow:muffler");
  check("two mounts only", !e1 && !e2 && e3 === "hollow.err.fitfull" && arms.specOf(bag.getItem(0)).mag === 14);
  p.isSneaking = true; await sleep(10); p.isSneaking = false; await sleep(8);
  const full = bag.getItem(0); full.setDynamicProperty("hollow:mag", 14); bag.setItem(0, full);
  arms.toggleFit(p, "hollow:deep_drum");
  check("taking the drum off returns rounds", mag() === 9 && count(bag, "hollow:rivet") === 5 && count(bag, "hollow:deep_drum") === 1);
  const m = dim.spawnEntity("hollow:breaker", { x: o.x + 2.5, y: o.y, z: o.z + 2.5 }); await sleep(5);
  inventoryOf(m).setItem(0, bag.getItem(0));
  check("breaker returns fittings", crush(m) === "ok" && count(inventoryOf(m), "hollow:spyglass_sight") === 1);
  m.remove();

  // armour, player against player
  const q = spawnSimulatedPlayer({ dimension: dim, x: o.x + 6.5, y: o.y, z: o.z + 0.5 }, "Target", GameMode.Survival);
  await sleep(80);
  const hurt = async () => {
    q.getComponent("health").resetToMaxValue(); await sleep(15);
    const before = hpOf(q); arms.wound(q, 8, p); await sleep(5); return before - hpOf(q);
  };
  const bare = await hurt();
  const eq = q.getComponent("equippable"), wear = [["Head", "diver_helm"], ["Chest", "diver_plate"], ["Legs", "diver_greaves"], ["Feet", "diver_boots"]];
  const worn = wear.every(([s, id]) => eq.setEquipment(EquipmentSlot[s], new ItemStack(`hollow:${id}`)));
  await sleep(15);
  const plated = await hurt();
  check("armour soaks damage", worn && bare === 8 && plated < bare * 0.6, `bare=${bare} plated=${plated}`);
  await sleep(15);
  world.gameRules.pvp = false;
  check("respects pvp off", arms.wound(q, 5, p) === false);
  world.gameRules.pvp = true;

  // a real slot must start its timer when it is mined out
  p.teleport({ x: sp.x + 0.5, y: top.y + 3, z: sp.z + 0.5 }); await sleep(80);
  let done;
  for (let cx = -2; cx <= 2 && !done; cx++) for (let cz = -2; cz <= 2 && !done; cz++) {
    const a = Math.floor(sp.x / 32) + cx, b = Math.floor(sp.z / 32) + cz, c = cell(a, b);
    c.slots.forEach((s, i) => {
      if (done || !Array.isArray(c.state[i]) || !s.type.startsWith("node")) return;
      const loc = { x: s.x, y: c.state[i][0], z: s.z };
      if (!dim.isChunkLoaded(loc)) return;
      let block; try { block = dim.getBlock(loc); } catch { return; }
      if (block?.typeId !== `hollow:${s.type}`) return;
      for (let n = 0; n < 4; n++) chip(p, dim.getBlock(loc));
      done = { state: cell(a, b).state[i], air: dim.getBlock(loc).isAir };
    });
  }
  check("mined slot starts its respawn timer", done?.air && typeof done.state === "number", JSON.stringify(done));
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
