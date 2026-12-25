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

  // gathering, on a pad above the terrain
  const o = { x: Math.floor(sp.x), y: Math.min(250, top.y + 30), z: Math.floor(sp.z) };
  for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) dim.setBlockType({ x: o.x + x, y: o.y - 1, z: o.z + z }, "minecraft:stone");
  p.teleport({ x: o.x + 0.5, y: o.y, z: o.z + 0.5 });
  const at = { x: o.x + 2, y: o.y, z: o.z };
  const hold = (id) => p.getComponent("equippable").setEquipment(EquipmentSlot.Mainhand, id ? new ItemStack(id) : undefined);
  p.selectedSlotIndex = 5;
  for (const id of Object.keys(NODES)) {
    hold(NODES[id].tool === "pick" ? "hollow:shale_pick" : "hollow:shale_hatchet");
    dim.setBlockType(at, id);
    await sleep(5);
    const before = count(bag, NODES[id].item);
    let hits = 0;
    const t0 = system.currentTick;
    while (dim.getBlock(at).typeId === id && system.currentTick - t0 < 500) {
      const w = dim.getBlock(at).permutation.getState("hollow:wear");
      p.lookAtBlock(at); p.breakBlock(at);
      for (let i = 0; i < 80; i++) { await sleep(1); const b = dim.getBlock(at); if (b.typeId !== id || b.permutation.getState("hollow:wear") !== w) { hits++; break; } }
      p.stopBreakingBlock();
      await sleep(2);
    }
    check(`mine ${id}`, hits === 4 && count(bag, NODES[id].item) > before, `hits=${hits} +${count(bag, NODES[id].item) - before} in ${system.currentTick - t0}t`);
  }
  const held = p.getComponent("equippable").getEquipment(EquipmentSlot.Mainhand), d = held?.getComponent("minecraft:durability");
  check("tool wears", d?.damage === 4, `damage=${d?.damage}`);
  const dig = async (id, want) => {
    dim.setBlockType(at, id); await sleep(5); p.lookAtBlock(at); p.breakBlock(at);
    for (let i = 0; i < 200 && dim.getBlock(at).typeId === id; i++) await sleep(1);
    p.stopBreakingBlock(); await sleep(5);
    check(`break ${id}`, dim.getBlock(at).isAir && want(), "");
  };
  const near = (id) => dim.getEntities({ type: "minecraft:item", location: at, maxDistance: 6 }).some((e) => e.getComponent("item").itemStack.typeId === id) || count(bag, id) > 0;
  await dig("hollow:drum", () => near("hollow:brass"));
  await dig("hollow:drum_tar", () => near("hollow:tar"));
  let timber = count(bag, "hollow:timber");
  await dig("minecraft:oak_log", () => count(bag, "hollow:timber") > timber && !near("minecraft:oak_log"));
  dim.setBlockType(at, "hollow:locker"); await sleep(5);
  hold(); p.lookAtBlock(at); p.interactWithBlock(at); await sleep(10);
  check("locker opens", dim.getBlock(at).isAir && near("hollow:brass"));
  dim.setBlockType(at, "hollow:bench_1"); await sleep(5);
  p.interactWithBlock(at); await sleep(10);
  check("bench survives use", dim.getBlock(at).typeId === "hollow:bench_1");
  dim.setBlockType(at, "minecraft:air");
  bag.clearAll();

  // crafting
  check("refuses without materials", craft.start(p, "shale_pick", 1, 0) === "hollow.err.short");
  give(p, "hollow:timber", 40); give(p, "hollow:shale", 24);
  check("starts", craft.start(p, "shale_pick", 2, 0) === undefined && count(bag, "hollow:timber") === 0);
  craft.cancel(p, 0);
  check("cancel refunds", count(bag, "hollow:timber") === 40 && count(bag, "hollow:shale") === 24);
  craft.start(p, "shale_pick", 2, 0);
  await sleep(20 * 13);
  check("queue delivers", count(bag, "hollow:shale_pick") === 2 && craft.queueOf(p).length === 0, `${count(bag, "hollow:shale_pick")}`);
  check("bench tier enforced", craft.start(p, "bench_2", 1, 0) === "hollow.err.tier");
  check("plan enforced", craft.start(p, "iron_pick", 1, 1) === "hollow.err.plan");
  check("study needs sample", craft.study(p, "iron_pick", 1) === "hollow.err.sample");
  give(p, "hollow:iron_pick", 1); give(p, "hollow:brass", 30);
  check("study", craft.study(p, "iron_pick", 1) === undefined && craft.plans(p).includes("iron_pick") && count(bag, "hollow:brass") === 0);
  bag.clearAll();

  // dressing
  p.selectedSlotIndex = 0; bag.setItem(0, new ItemStack("hollow:bandage", 2));
  p.getComponent("health").setCurrentValue(8);
  p.useItemInSlot(0); await sleep(45); p.stopUsingItem();
  check("dressing heals", p.getComponent("health").currentValue >= 12 && count(bag, "hollow:bandage") === 1, `hp=${p.getComponent("health").currentValue} left=${count(bag, "hollow:bandage")}`);
  bag.clearAll();

  // breaker
  const m = dim.spawnEntity("hollow:breaker", { x: o.x + 2.5, y: o.y, z: o.z + 0.5 });
  await sleep(10);
  const box = inventoryOf(m);
  check("breaker has 27 slots", box?.size === 27);
  box.setItem(0, new ItemStack("hollow:sprocket", 3)); box.setItem(1, new ItemStack("minecraft:dirt", 5));
  p.lookAtEntity(m); await sleep(5); p.attackEntity(m); await sleep(5);
  check("hit starts it", m.isValid && m.getProperty("hollow:running") === true);
  await sleep(200);
  check("breaks sprockets", count(box, "hollow:sprocket") === 0 && count(box, "hollow:brass") === 24 && count(box, "minecraft:dirt") === 5, `brass=${count(box, "hollow:brass")}`);
  check("stops when empty", m.getProperty("hollow:running") === false);
  box.setItem(0, new ItemStack("hollow:sprocket", 1));
  for (let i = 9; i < 27; i++) box.setItem(i, new ItemStack("minecraft:dirt", 64));
  check("full tray keeps item", crush(m) === "full" && count(box, "hollow:sprocket") === 1);
  m.remove();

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
