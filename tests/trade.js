// Prices, shops, stalls, the peace of a town, and riding a crab.
import "./main.js";
import { world, system, ItemStack, GameMode, BlockPermutation } from "@minecraft/server";
import { spawnSimulatedPlayer } from "@minecraft/server-gametest";
import { SHOPS, SALVAGE } from "./data.js";
import { SITES } from "./plans.js";
import { SITE, TRADE } from "./config.js";
import * as sites from "./sites.js";
import * as folk from "./folk.js";
import * as stall from "./stall.js";
import * as raid from "./raid.js";
import * as chart from "./chart.js";
import { deal, left } from "./trade.js";
import { mapCentre } from "./edge.js";
import { count, give, inventoryOf } from "./util.js";

let bad = 0;
const check = (name, ok, info = "") => { if (!ok) bad++; console.warn(`[T] ${ok ? "ok  " : "FAIL"} ${name} ${info}`); };
const sleep = (n) => system.waitTicks(n), B = "hollow:brass";

async function run() {
  const dim = world.getDimension("overworld"), sp = world.getDefaultSpawnLocation(), X = Math.floor(sp.x), Z = Math.floor(sp.z), Y = 200, m = mapCentre();
  await world.tickingAreaManager.createTickingArea("t", { dimension: dim, from: { x: X - 30, y: 0, z: Z - 30 }, to: { x: X + 30, y: 0, z: Z + 30 } });
  // money must not breed: nothing sells for more than it costs, whole, broken up or passed along
  const cost = {}, worth = {}, wrong = [];
  for (const [n, s] of Object.entries(SHOPS)) for (const d of s.deals) {
    for (const [id] of [d.get, d.pay]) if (id !== "hollow:shorecrab") try { new ItemStack(id); } catch { wrong.push(`${n}: no ${id}`); }
    if (d.pay[0] === B) cost[d.get[0]] = Math.min(cost[d.get[0]] ?? 1e9, d.pay[1] / d.get[1]);
    if (d.get[0] === B) worth[d.pay[0]] = Math.max(worth[d.pay[0]] ?? 0, d.get[1] / d.pay[1]);
  }
  for (let i = 0; i < 4; i++) for (const s of Object.values(SHOPS)) for (const d of s.deals) if (d.pay[0] !== B && cost[d.pay[0]]) cost[d.get[0]] = Math.min(cost[d.get[0]] ?? 1e9, (cost[d.pay[0]] * d.pay[1]) / d.get[1]);
  const brass = (id, deep = 0) => Math.max(worth[id] ?? 0, id === B ? 1 : 0, deep > 3 ? 0 : Object.entries(SALVAGE[id] ?? {}).reduce((s, [k, n]) => s + n * brass(k, deep + 1), 0));
  for (const [id, c] of Object.entries(cost)) if (brass(id) >= c) wrong.push(`${id} costs ${c.toFixed(1)}, yields ${brass(id).toFixed(1)}`);
  check("no money machine, every item exists", wrong.length === 0, wrong.join("; "));
  const shops = new Set(Object.values(SITES).flatMap((s) => (s.folk ?? []).map((f) => f[3])));
  check("every shop has a keeper", Object.keys(SHOPS).every((s) => shops.has(s)) && [...shops].every((s) => s === "crab" || SHOPS[s]));
  check("clocks", folk.fairClock(0) === TRADE.fair.open && folk.fairClock(TRADE.fair.open) < 0 && folk.fairClock(TRADE.fair.every - 5) === -5 && folk.tinkerAt(0).join() !== folk.tinkerAt(TRADE.tinker).join());

  for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) dim.setBlockType({ x: X + x, y: Y, z: Z + z }, "minecraft:smooth_stone");
  const p = spawnSimulatedPlayer({ dimension: dim, x: X + 0.5, y: Y + 1, z: Z + 0.5 }, "Buyer", GameMode.Survival), o = spawnSimulatedPlayer({ dimension: dim, x: X + 5.5, y: Y + 1, z: Z + 0.5 }, "Seller", GameMode.Survival);
  await sleep(40);
  const bag = inventoryOf(p), obag = inventoryOf(o); bag.clearAll(); obag.clearAll();
  // shop
  give(p, B, 60);
  const l0 = left("chandler", 0), e1 = deal(p, "chandler", 0, 2);
  check("buying", !e1 && count(bag, "hollow:timber") === 100 && count(bag, B) === 36 && left("chandler", 0) === l0 - 2);
  check("no money, no goods", deal(p, "armourer", 1, 1) === "hollow.trade.poor" && count(bag, B) === 36 && deal(p, "chandler", 0, -3) !== undefined);
  give(p, "hollow:harbour_seal", 9); const e2 = deal(p, "buyer", 0, 6);
  check("selling, and the buyer runs dry", !e2 && count(bag, B) === 36 + 270 && deal(p, "buyer", 0, 1) === "hollow.trade.sold", `${e2} ${count(bag, B)}`);
  // stall
  const at = { x: X + 5, y: Y + 1, z: Z + 4 };
  give(o, "hollow:stall", 1); o.selectedSlotIndex = 0; await sleep(2);
  o.useItemInSlotOnBlock(0, { x: at.x, y: Y, z: at.z }, "Up"); await sleep(5);
  check("stall opens under its owner", stall.stallAt(at)?.owner === o.id, dim.getBlock(at).typeId);
  give(o, "hollow:rivet", 40);
  const pistol = new ItemStack("hollow:rivet_pistol"); pistol.getComponent("minecraft:durability").damage = 9; obag.addItem(pistol);
  check("worn guns cannot be listed", stall.sellable(o).includes("hollow:rivet") && !stall.sellable(o).includes("hollow:rivet_pistol"));
  const e3 = stall.offer(o, at, ["hollow:rivet", 10], [B, 7]);
  const e4 = stall.purchase(p, at, 0, 2);
  check("sale", !e3 && !e4 && count(bag, "hollow:rivet") === 20 && stall.stallAt(at).till[B] === 14 && stall.stallAt(at).offers[0].stock === 20, `${e3} ${e4}`);
  const before = count(bag, B), e5 = stall.purchase(p, at, 0, 1, undefined, TRADE.gullFee);
  check("gulls take their fee", !e5 && count(bag, B) === before - 7 - TRADE.gullFee);
  check("stale or greedy orders fail", stall.purchase(p, at, 0, 1, { get: ["hollow:rivet", 99], pay: [B, 1] }) === "hollow.stall.changed" && stall.purchase(p, at, 0, 9) === "hollow.trade.sold" && stall.offer(p, at, ["hollow:rivet", 1], [B, 1]) === "hollow.stall.notyours" && stall.offer(o, at, ["hollow:rivet", 0.5], [B, 1]) === "hollow.stall.number");
  p.teleport({ x: at.x + 0.5, y: Y + 1, z: at.z - 1.5 }); await sleep(3);
  p.breakBlock(at); await sleep(100); p.stopBreakingBlock();
  check("strangers cannot take it down", dim.getBlock(at).typeId === "hollow:stall");
  stall.empty(o, at);
  check("earnings", count(obag, B) === 21);
  for (let i = 0; i < 9 && dim.getBlock(at).typeId === "hollow:stall"; i++) raid.batter(dim.getBlock(at), 4);
  await sleep(3);
  check("charges do, and the goods spill", dim.getBlock(at).isAir && !stall.stallAt(at) && dim.getEntities({ type: "minecraft:item", location: at, maxDistance: 4 }).some((e) => e.getComponent("item").itemStack.typeId === "hollow:rivet"));

  // riding
  const crab = dim.spawnEntity("hollow:shorecrab", { x: X - 6.5, y: Y + 1, z: Z - 8.5 }); p.teleport({ x: X - 6.5, y: Y + 1, z: Z - 6.5 }); await sleep(5);
  p.interactWithEntity(crab); await sleep(5);
  const on = crab.getComponent("minecraft:rideable")?.getRiders().length === 1, c0 = crab.location;
  p.setRotation({ x: 0, y: 0 }); await sleep(2); p.moveRelative(0, 1, 1); await sleep(40); p.stopMoving();
  const gone = crab.isValid ? Math.hypot(crab.location.x - c0.x, crab.location.z - c0.z) : -1;
  check("crab carries a rider", on, `moved ${gone.toFixed(1)}`);
  if (crab.isValid) { crab.getComponent("minecraft:rideable").ejectRiders(); crab.remove(); }

  // the town itself
  const [gx, gz] = sites.squaresOf("quay")[0], home = { x: m.x + gx * SITE.grid, y: 220, z: m.z + gz * SITE.grid };
  p.setGameMode(GameMode.Creative); p.teleport(home);
  for (let i = 0; i < 160 && !sites.site(gx, gz); i++) { await sleep(10); if (p.location.y < 150) p.teleport(home); }
  const s = sites.site(gx, gz);
  check("the quay goes up", s && !s.none, JSON.stringify(s));
  if (!s || s.none) return;
  await world.tickingAreaManager.createTickingArea("q", { dimension: dim, from: { x: s.x - 40, y: 0, z: s.z - 40 }, to: { x: s.x + 40, y: 0, z: s.z + 40 } });
  p.teleport({ x: s.x + 3.5, y: s.y + 1, z: s.z + 3.5 }); o.teleport({ x: s.x + 5.5, y: s.y + 1, z: s.z + 3.5 }); p.setGameMode(GameMode.Survival);
  for (let i = 0; i < 6; i++) { sites.tend(dim, s); await sleep(20); }
  const all = dim.getEntities({ type: "hollow:trader", location: s, maxDistance: 45 }), kept = new Set(all.map(folk.shopOf));
  check("every booth is kept, once", all.length === 8 && kept.size === 8, [...kept].join());
  const hp = o.getComponent("health"); hp.resetToMaxValue(); o.applyDamage(5, { cause: "entityAttack", damagingEntity: p }); await sleep(3);
  const calm = hp.currentValue === hp.effectiveMax;
  check("peace holds in town", calm && !!sites.townAt(p.location), `${hp.currentValue}`);
  const t = all[0]; t.applyDamage(50); await sleep(3);
  check("traders do not die", t.isValid);
  dim.spawnEntity("hollow:deckhand", { x: s.x + 8, y: s.y + 1, z: s.z }); sites.tend(dim, s); await sleep(3);
  check("guards are turned away", dim.getEntities({ families: ["monster"], location: s, maxDistance: 30 }).length === 0);
  check("chart shows safe ground", chart.entries(p.location).some((e) => e.key === "quay" && e.safe));
  o.teleport({ x: X + 0.5, y: Y + 1, z: Z + 0.5 }); await sleep(30); hp.resetToMaxValue(); o.applyDamage(5, { cause: "entityAttack", damagingEntity: p }); await sleep(3);
  check("and only there", hp.currentValue < hp.effectiveMax, `${hp.currentValue}`);
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => run().catch((e) => { bad++; console.error(`[T] FAIL crashed ${e}\n${e.stack}`); }).finally(() => console.warn(`[T] DONE failures=${bad}`)), 60));
