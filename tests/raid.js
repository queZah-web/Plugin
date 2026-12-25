// Sets charges on a real wall, burns timber, pries, shoots, and checks the alarm.
import "./main.js";
import { world, system, ItemStack, GameMode } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import * as raid from "./raid.js";
import * as hull from "./hull.js";
import * as claims from "./claims.js";
import * as doors from "./doors.js";
import { RAID } from "./config.js";
import { count, give, inventoryOf, now } from "./util.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n);

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation(), X = Math.floor(sp.x), Z = Math.floor(sp.z);
  await world.tickingAreaManager.createTickingArea("t", { dimension: dim, from: { x: X - 48, y: 0, z: Z - 48 }, to: { x: X + 48, y: 0, z: Z + 48 } });
  const Y = Math.min(200, dim.getTopmostBlock({ x: X, z: Z }).y + 40), at = (x, y, z) => dim.getBlock({ x: X + x, y: Y + y, z: Z + z });
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) at(x, 0, z).setType("minecraft:obsidian");
  const wall = (id, z = 4) => { for (let x = -3; x <= 3; x++) for (let y = 1; y <= 5; y++) at(x, y, z).setType(id); };
  const holes = (z = 4) => { let n = 0; for (let x = -3; x <= 3; x++) for (let y = 1; y <= 5; y++) if (at(x, y, z).isAir) n++; return n; };
  const p = spawnSimulatedPlayer({ dimension: dim, x: X + 0.5, y: Y + 1, z: Z + 0.5 }, "Raider", GameMode.Survival);
  const o = spawnSimulatedPlayer({ dimension: dim, x: X + 8.5, y: Y + 1, z: Z - 8 }, "Owner", GameMode.Survival);
  await sleep(100);
  const bag = inventoryOf(p), full = () => { p.getComponent("health").resetToMaxValue(); };
  const charges = (id = "limpet") => dim.getEntities({ type: `hollow:${id}` });
  const centre = { x: X + 0.5, y: Y + 3.5, z: Z + 3.95 }, L = RAID.charges.limpet;

  // how many limpets each tier takes at the point it is stuck to
  for (const [tier, lo, hi] of [[1, 1, 1], [2, 2, 2], [3, 4, 4], [4, 4, 16]]) {
    wall(`hollow:hull_${tier}`);
    let n = 0;
    while (!at(0, 3, 4).isAir && n < 30) { raid.blast(dim, centre, L); n++; }
    check(`limpets through tier ${tier}`, n >= lo && n <= hi && (tier > 1 || holes() >= 3), `n=${n} holes=${holes()}`);
  }
  // cover: a second wall behind the first
  wall("hollow:hull_1"); wall("hollow:hull_1", 5);
  raid.blast(dim, centre, L);
  check("the wall behind is spared", at(0, 3, 4).isAir && !at(0, 3, 5).isAir, `strain=${hull.strainOf(at(0, 3, 5))}`);
  wall("minecraft:air", 5);
  wall("minecraft:cobblestone"); raid.blast(dim, centre, L);
  check("cobblestone is no fortress", at(0, 3, 4).isAir, `holes=${holes()}`);
  wall("hollow:hull_3"); raid.blast(dim, { x: X + 0.5, y: Y + 1.3, z: Z + 3.5 }, RAID.charges.depth_charge);
  check("one depth charge opens iron", holes() >= 4 && holes() <= 14, `holes=${holes()}`);
  full();

  // by hand, inside someone's paid claim
  for (let x = -10; x <= 10; x++) for (let z = -10; z <= 10; z++) if (at(x, 0, z).isAir) at(x, 0, z).setType("minecraft:obsidian");
  wall("hollow:hull_1"); at(0, 1, 8).setType("hollow:mooring_post");
  const c = claims.found(o, at(0, 1, 8).location);
  bag.clearAll(); bag.setItem(0, new ItemStack("hollow:limpet", 3)); p.selectedSlotIndex = 0;
  p.teleport({ x: X + 0.5, y: Y + 1, z: Z + 1.5 }); await sleep(5);
  p.useItemInSlotOnBlock(0, { x: X, y: Y + 2, z: Z + 4 }, "North"); await sleep(6);
  let e = charges()[0];
  check("limpet sticks to an enemy wall", charges().length === 1 && count(bag, "hollow:limpet") === 2 && e?.getProperty("hollow:side") === 2, `n=${charges().length} left=${count(bag, "hollow:limpet")}`);
  const y0 = e?.location.y; await sleep(20);
  check("and stays there", e?.isValid && Math.abs(e.location.y - y0) < 0.01);
  for (let i = 0; i < 3; i++) { p.lookAtEntity(e); await sleep(2); p.attackEntity(e); await sleep(12); }
  check("three knocks pry it off", charges().length === 0 && count(bag, "hollow:limpet") === 3 && holes() === 0, `n=${charges().length} left=${count(bag, "hollow:limpet")}`);

  p.useItemInSlotOnBlock(0, { x: X, y: Y + 2, z: Z + 4 }, "North"); await sleep(4);
  p.teleport({ x: X - 8, y: Y + 1, z: Z - 8 });
  const t0 = system.currentTick; while (charges().length && system.currentTick - t0 < 240) await sleep(1);
  await sleep(2);
  check("fuse burns down and breaches", holes() >= 3, `after ${system.currentTick - t0}t holes=${holes()}`);
  const live = claims.postAt(c);
  check("watch log and siege", live?.log?.[0]?.[1] === "limpet" && live.log[0][2] >= 3 && claims.besieged(live), JSON.stringify(live?.log));
  give(o, "hollow:shale", 60);
  check("no mending under fire", hull.rework(o, "upgrade", at(3, 1, 4), "North") === "hollow.err.siege");
  live.hit = now() - 60; claims.store(live);
  check("mending afterwards", hull.rework(o, "upgrade", at(3, 1, 4), "North") === undefined);

  // shot charge
  p.teleport({ x: X + 0.5, y: Y + 1, z: Z - 6 }); wall("hollow:hull_1"); await sleep(3);
  raid.setCharge(p, "limpet", at(0, 2, 4), "North"); await sleep(3);
  bag.setItem(1, new ItemStack("hollow:lineman_rifle")); p.selectedSlotIndex = 1; await sleep(8);
  const g = bag.getItem(1); g.setDynamicProperty("hollow:mag", 5); bag.setItem(1, g); await sleep(5);
  e = charges()[0]; p.lookAtLocation({ x: e.location.x, y: e.location.y + 0.3, z: e.location.z }); await sleep(3);
  p.useItemInSlot(1); await sleep(12); p.stopUsingItem();
  check("shooting it sets it off", charges().length === 0 && holes() > 0, `holes=${holes()}`);

  // doors
  wall("hollow:hull_4"); at(0, 1, 4).setType("minecraft:air"); at(0, 2, 4).setType("minecraft:air");
  const door = { x: X + 0.5, y: Y + 1.8, z: Z + 3.95 };
  for (const [kind, want] of [["timber", 1], ["bulkhead", 3]]) {
    for (let x = -4; x <= 4; x++) for (let z = 0; z <= 8; z++) if (at(x, 0, z).isAir) at(x, 0, z).setType("minecraft:obsidian");
    give(o, "hollow:signal_lock", 1);
    doors.hang(o, kind, at(0, 1, 4).location); doors.fitLock(o, at(0, 1, 4), [0, 1, 2, 3]);
    if (doors.lockOf(at(0, 1, 4)) === undefined) check(`${kind} hangs`, false);
    let n = 0; while (doors.isDoor(at(0, 1, 4)) && n < 9) { raid.blast(dim, door, L); n++; }
    check(`${kind} door`, n >= want && n <= want + 1 && at(0, 2, 4).isAir && !doors.lockOf(at(0, 1, 4)), `n=${n}`);
  }

  // tar: burns timber, not shale
  wall("hollow:hull_1"); full();
  bag.clearAll(); bag.setItem(0, new ItemStack("hollow:tar_pot", 2)); p.selectedSlotIndex = 0;
  p.teleport({ x: X + 0.5, y: Y + 1, z: Z - 1.5 }); await sleep(3);
  p.lookAtLocation({ x: X + 0.5, y: Y + 3, z: Z + 4 }); await sleep(3);
  p.useItemInSlot(0); await sleep(190);
  let sore = 0; for (let x = -3; x <= 3; x++) for (let y = 1; y <= 5; y++) { const b = at(x, y, 4); if (b.isAir || hull.strainOf(b)) sore++; }
  check("thrown tar burns timber", sore >= 4 && count(bag, "hollow:tar_pot") === 1, `sore=${sore} left=${count(bag, "hollow:tar_pot")}`);
  wall("hollow:hull_2");
  for (let i = 0; i < 20; i++) raid.burn({ dim, at: { x: X + 0.5, y: Y + 3, z: Z + 3.8 }, by: p });
  check("shale does not burn", holes() === 0 && hull.strainOf(at(0, 3, 4)) === 0);

  // away crew, then the post itself
  o.remove?.(); await sleep(10);
  const online = claims.crewOnline(claims.postAt(c));
  wall("hollow:hull_1"); raid.blast(dim, centre, L);
  check("absent crew: thicker walls", !online && !at(0, 3, 4).isAir && hull.strainOf(at(0, 3, 4)) >= 2, `online=${online}`);
  let n = 0; while (claims.postAt(c) && n < 9) { raid.blast(dim, { x: c.x + 0.5, y: c.y + 0.5, z: c.z - 0.05 }, L); n++; }
  check("the post can fall", n >= 2 && n <= 5 && at(0, 1, 8).isAir && !claims.barred(p, c), `n=${n}`);
  const d0 = raid.setCharge(p, "depth_charge", at(5, 0, 0), "North");
  check("depth charge needs a floor", d0 === "hollow.err.flat");
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
