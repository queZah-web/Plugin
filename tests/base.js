// Raises a two-storey base with the mallet, locks it, and sends a stranger at it.
import "./main.js";
import { world, system, ItemStack, GameMode } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import * as hull from "./hull.js";
import * as claims from "./claims.js";
import * as doors from "./doors.js";
import { count, give, inventoryOf, now } from "./util.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n);

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation();
  const X = Math.floor(sp.x / 4) * 4, Z = Math.floor(sp.z / 4) * 4;
  await world.tickingAreaManager.createTickingArea("t", { dimension: dim, from: { x: X - 48, y: 0, z: Z - 48 }, to: { x: X + 48, y: 0, z: Z + 48 } });
  const Y = Math.min(200, dim.getTopmostBlock({ x: X, z: Z }).y + 30);
  for (let x = -8; x <= 14; x++) for (let z = -8; z <= 14; z++) dim.setBlockType({ x: X + x, y: Y, z: Z + z }, "minecraft:dirt");
  const p = spawnSimulatedPlayer({ dimension: dim, x: X - 3, y: Y + 1, z: Z - 3 }, "Mason", GameMode.Survival);
  await sleep(30);
  const bag = inventoryOf(p), at = (x, y, z) => dim.getBlock({ x: X + x, y: Y + y, z: Z + z });
  const is = (x, y, z, id) => at(x, y, z).typeId === id;
  const look = async (yaw) => { p.setRotation({ x: 0, y: yaw }); await sleep(2); };
  const stock = (id, n) => { bag.clearAll(); give(p, id, n); };

  stock("hollow:timber", 10);
  check("needs materials", hull.build(p, "floor", at(1, 0, 1), "Up") === "hollow.err.short" && at(1, 1, 1).isAir);
  stock("hollow:timber", 600);
  check("wall needs a floor", hull.build(p, "wall", at(1, 0, 1), "Up") === "hollow.err.onfloor");
  let e = hull.build(p, "floor", at(2, 0, 2), "Up");
  check("floor", !e && is(0, 1, 0, "hollow:hull_1") && is(4, 1, 4, "hollow:hull_1") && count(bag, "hollow:timber") === 575, `${e} left=${count(bag, "hollow:timber")}`);
  check("not twice", hull.build(p, "floor", at(2, 0, 2), "Up") === "hollow.err.already");
  e = hull.build(p, "floor", at(4, 1, 2), "East");
  check("floor extends, sharing its edge", !e && is(8, 1, 2, "hollow:hull_1") && count(bag, "hollow:timber") === 555, `${e} left=${count(bag, "hollow:timber")}`);

  const walls = [];
  await look(180); walls.push(hull.build(p, "wall", at(2, 1, 2), "Up"));    // north
  await look(90); walls.push(hull.build(p, "port", at(2, 1, 2), "Up"));     // west
  await look(0); walls.push(hull.build(p, "doorway", at(2, 1, 2), "Up"));   // south
  await look(-90); walls.push(hull.build(p, "wall", at(2, 1, 2), "Up"));    // east
  check("four walls", walls.every((w) => !w) && is(2, 2, 0, "hollow:hull_1") && is(0, 3, 2, "minecraft:air") && is(0, 2, 2, "hollow:hull_1")
    && is(2, 2, 4, "minecraft:air") && is(2, 3, 4, "minecraft:air") && is(2, 4, 4, "hollow:hull_1") && is(4, 3, 2, "hollow:hull_1"), JSON.stringify(walls));
  e = hull.build(p, "floor", at(0, 2, 1), "East");
  check("ceiling from a wall", !e && is(2, 5, 2, "hollow:hull_1") && is(0, 5, 0, "hollow:hull_1"), `${e}`);
  e = hull.build(p, "floor", at(4, 3, 1), "East");
  check("next ceiling lines up", !e && is(6, 5, 2, "hollow:hull_1") && is(6, 6, 2, "minecraft:air"), `${e}`);
  e = hull.build(p, "floor", at(8, 5, 2), "East");
  check("a raised floor drops its own posts", !e && is(12, 3, 0, "hollow:hull_1"), `${e}`);
  e = hull.build(p, "floor", at(12, 5, 2), "East");
  check("one overhang holds", !e && at(16, 4, 0).isAir, `${e}`);
  e = hull.build(p, "floor", at(16, 5, 2), "East");
  check("no floating bridges", e === "hollow.err.support", `${e}`);

  await look(0);
  e = hull.build(p, "stairs", at(1, 1, 2), "Up");
  check("stairs open the ceiling", !e && is(1, 2, 1, "hollow:hull_step") && is(1, 4, 3, "hollow:hull_step") && is(1, 5, 4, "hollow:hull_step") && at(1, 5, 2).isAir && is(2, 5, 2, "hollow:hull_1"), `${e}`);
  e = hull.build(p, "stairs", at(6, 1, 2), "Up"); // the open cell next door, walked from the front
  p.teleport({ x: X + 6.5, y: Y + 2, z: Z + 0.4 }); await sleep(5);
  p.moveToLocation({ x: X + 6.5, y: Y + 6, z: Z + 4.7 });
  let high = 0; for (let i = 0; i < 50; i++) { await sleep(1); high = Math.max(high, p.location.y); }
  p.stopMoving();
  check("a player walks up them without jumping", !e && high >= Y + 5.99, `${e} climbed ${(high - Y - 2).toFixed(2)} of 4`);
  p.teleport({ x: X - 3, y: Y + 1, z: Z - 3 }); await sleep(5);

  // working the hull
  stock("hollow:shale", 200);
  e = hull.rework(p, "upgrade", at(2, 3, 0), "North");
  check("upgrade a wall", !e && is(2, 2, 0, "hollow:hull_2") && is(0, 4, 0, "hollow:hull_2") && is(2, 2, 4, "minecraft:air"), `${e} used=${200 - count(bag, "hollow:shale")}`);
  hull.strain(at(2, 3, 0)); hull.strain(at(2, 3, 0));
  check("strain shows", hull.strainOf(at(2, 3, 0)) === 2);
  e = hull.rework(p, "repair", at(1, 3, 0), "North");
  check("repair", !e && hull.strainOf(at(2, 3, 0)) === 0, `${e}`);
  for (let i = 0; i < 4; i++) hull.strain(at(6, 1, 2));
  check("four strains break it", at(6, 1, 2).isAir);
  check("demolish is for crew", hull.rework(p, "demolish", at(2, 3, 0), "North") === "hollow.err.notcrew");

  // mooring
  const post = { x: X + 3, y: Y + 2, z: Z + 2 };
  check("may moor", claims.refusal(p, post) === undefined);
  // by hand: the post as a block, then the mallet as an item
  p.teleport({ x: X + 2.5, y: Y + 2, z: Z + 3.4 }); await sleep(3);
  bag.clearAll(); p.selectedSlotIndex = 0; bag.setItem(0, new ItemStack("hollow:mooring_post", 2)); await sleep(3);
  p.useItemInSlotOnBlock(0, { x: X + 3, y: Y + 1, z: Z + 2 }, "Up"); await sleep(6);
  check("placing the post founds the claim", dim.getBlock(post).typeId === "hollow:mooring_post" && claims.postAt(post)?.owner === p.id && claims.paid(claims.postAt(post)));
  p.teleport({ x: X - 3, y: Y + 1, z: Z - 3 }); await sleep(3);
  p.useItemInSlotOnBlock(0, { x: X - 6, y: Y, z: Z - 3 }, "Up"); await sleep(6);
  check("a second post is turned away", at(-6, 1, -3).isAir && count(bag, "hollow:mooring_post") === 1, at(-6, 1, -3).typeId);
  bag.clearAll(); bag.setItem(0, new ItemStack("hollow:rigging_mallet")); give(p, "hollow:timber", 60); hull.setMode(p, "floor");
  for (let x = -8; x <= -4; x++) for (let z = -8; z <= -4; z++) at(x, 1, z).setType("minecraft:air");
  check("will not build into someone", hull.build(p, "floor", at(-6, 0, -6), "Up") === "hollow.err.standing");
  p.teleport({ x: X - 1.5, y: Y + 1, z: Z - 1.5 }); await sleep(3);
  p.lookAtBlock({ x: X - 6, y: Y, z: Z - 6 }); await sleep(20); // long enough for the outline to be drawn a few times
  p.useItemInSlotOnBlock(0, { x: X - 6, y: Y, z: Z - 6 }, "Up"); await sleep(6);
  check("mallet in hand builds once", is(-6, 1, -6, "hollow:hull_1") && count(bag, "hollow:timber") === 35, `${at(-6, 1, -6).typeId} left=${count(bag, "hollow:timber")}`);
  check("no second claim beside it", claims.refusal(p, { ...post, x: post.x + 40 }) === "hollow.err.near" && claims.refusal(p, { ...post, x: post.x + 90 }) === undefined);
  const tiers = claims.survey(claims.postAt(post));
  check("survey counts hull", tiers && tiers[0] > 60 && tiers[1] >= 15, JSON.stringify(tiers));
  const cost = claims.dues(tiers);
  bag.clearAll(); for (const [id, n] of Object.entries(cost)) give(p, id, n);
  e = claims.pay(p, claims.postAt(post), 1);
  check("pay a day", !e && claims.postAt(post).until > now() + 86000 && Object.keys(cost).every((id) => count(bag, id) === 0), `${e} ${JSON.stringify(cost)}`);
  claims.reweigh(claims.postAt(post), tiers.map((n) => n * 2));
  const left = claims.postAt(post).until - now();
  check("growing the base eats paid time", left > 42000 && left < 44000, `${left}`);

  // stranger
  const q = spawnSimulatedPlayer({ dimension: dim, x: X + 2.5, y: Y + 1, z: Z + 7.5 }, "Stranger", GameMode.Survival);
  await sleep(100);
  const dig = async (who, b, ticks) => { const { x, y, z } = b.location, id = b.typeId; who.lookAtBlock({ x, y, z }); who.breakBlock({ x, y, z }); for (let i = 0; i < ticks && dim.getBlock({ x, y, z }).typeId === id && !hull.strainOf(dim.getBlock({ x, y, z })); i++) await sleep(1); who.stopBreakingBlock(); await sleep(3); return dim.getBlock({ x, y, z }); };
  let b = await dig(q, at(1, 3, 4), 130);
  check("stranger cannot chip hull", b.typeId === "hollow:hull_1" && hull.strainOf(b) === 0);
  b = await dig(q, at(2, 0, 9), 60);
  check("stranger cannot dig the ground", b.typeId === "minecraft:dirt");
  inventoryOf(q).setItem(0, new ItemStack("minecraft:cobblestone", 8)); q.selectedSlotIndex = 0; await sleep(2);
  q.useItemInSlotOnBlock(0, { x: X + 2, y: Y, z: Z + 8 }, "Up"); await sleep(4);
  check("stranger cannot build", at(2, 1, 8).isAir);
  give(q, "hollow:timber", 100);
  for (let x = 8; x <= 12; x++) for (let z = 8; z <= 12; z++) at(x, 1, z).setType("minecraft:air"); // scatter may have used the spot
  e = hull.build(q, "floor", at(10, 0, 10), "Up");
  check("nor with the mallet", e === "hollow.claim.barred", `${e}`);
  inventoryOf(p).setItem(0, new ItemStack("minecraft:cobblestone", 8)); p.selectedSlotIndex = 0; await sleep(2);
  p.useItemInSlotOnBlock(0, { x: X - 6, y: Y, z: Z - 3 }, "Up"); await sleep(4);
  check("owner can", is(-6, 1, -3, "minecraft:cobblestone"));

  // door and lock
  p.teleport({ x: X + 2.5, y: Y + 1, z: Z + 6.5 }, { rotation: { x: 0, y: 180 } }); q.teleport({ x: X + 4.5, y: Y + 1, z: Z + 7.5 }); await sleep(5);
  bag.clearAll(); bag.setItem(0, new ItemStack("hollow:timber_door")); bag.setItem(3, new ItemStack("hollow:signal_lock")); p.selectedSlotIndex = 0; await sleep(2);
  p.useItemInSlotOnBlock(0, { x: X + 2, y: Y + 1, z: Z + 4 }, "Up"); await sleep(4);
  check("door hangs", is(2, 2, 4, "hollow:door_timber") && is(2, 3, 4, "hollow:door_timber") && count(bag, "hollow:timber_door") === 0, `${at(2, 2, 4).typeId}`);
  if (doors.isDoor(at(2, 2, 4))) {
    p.selectedSlotIndex = 5; await sleep(2);
    p.interactWithBlock({ x: X + 2, y: Y + 3, z: Z + 4 }); await sleep(4);
    check("both halves open", [2, 3].every((y) => at(2, y, 4).permutation.getState("hollow:open")));
    doors.toggle(at(2, 2, 4));
    check("lock fits", !doors.fitLock(p, at(2, 3, 4), [1, 2, 3, 4]) && count(bag, "hollow:signal_lock") === 0 && doors.lockOf(at(2, 2, 4))?.owner === p.id);
    check("stranger is not known", !doors.mayPass(q, doors.lockOf(at(2, 2, 4))));
    const hp = q.getComponent("health").currentValue;
    check("wrong flags bite", !doors.tryCode(q, at(2, 2, 4), [0, 0, 0, 0]) && q.getComponent("health").currentValue < hp);
    check("no rapid guessing", !doors.tryCode(q, at(2, 2, 4), [1, 2, 3, 4]));
    await sleep(65);
    check("right flags open", doors.tryCode(q, at(2, 2, 4), [1, 2, 3, 4]) && doors.mayPass(q, doors.lockOf(at(2, 2, 4))));
    p.selectedSlotIndex = 6; await dig(p, at(2, 2, 4), 200);
    check("taking the door down returns it all", at(2, 2, 4).isAir && at(2, 3, 4).isAir && count(bag, "hollow:timber_door") === 1 && count(bag, "hollow:signal_lock") === 1 && !doors.lockOf(at(2, 2, 4)));
  }

  // lapse
  const c = claims.postAt(post); c.until = 0; c.grace = 0; claims.store(c);
  check("lapsed claim lets strangers in", !claims.barred(q, post) && !claims.sheltered(post));
  b = await dig(q, at(1, 3, 4), 130);
  check("then hull can be chipped", hull.strainOf(b) === 1);
  check("crew demolish", !hull.rework(p, "demolish", at(2, 3, 0), "North") && at(2, 3, 0).isAir);
  world.gameRules.randomTickSpeed = 3000; await sleep(100); world.gameRules.randomTickSpeed = 1;
  let worn = 0; for (let x = 0; x <= 8; x++) for (let z = 0; z <= 4; z++) for (const y of [1, 5]) { const k = at(x, y, z); if (k.isAir || hull.strainOf(k)) worn++; }
  check("unpaid hull rots", worn > 20, `worn=${worn}`);
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
