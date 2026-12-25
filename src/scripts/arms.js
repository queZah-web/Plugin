// Guns. While the trigger is held the magazine lives in memory; the item is only written once the
// burst ends, because touching the held stack would cut the use short.
import { townAt } from "./sites.js";
import { world, system, CameraShakeType, EntityDamageCause, EntitySwingSource } from "@minecraft/server";
import { FITTINGS, GUNS } from "./data.js";
import { MAP } from "./config.js";
import { pastEdge } from "./edge.js";
import { spill } from "./gather.js";
import { emptied } from "./scatter.js";
import { count, every, give, guard, inventoryOf, isCreative, nameOf, t, take } from "./util.js";

export const GUN_SLOTS = 2;
const triggers = new Map(); // player id -> live burst
const reloads = new Map(); // player id -> { slot, uid, left, total }
const cooling = new Map(); // player id -> { ready, bloom, tick }
const wounds = new Map(); // entity id -> damage waiting for the hurt window to pass
const dents = new Map(); // drum position -> damage taken
const zoomed = new Set();

const held = (p) => inventoryOf(p)?.getItem(p.selectedSlotIndex);
export const isArmed = (p) => !!GUNS[held(p)?.typeId];
export const fitsOf = (item) => {
  const raw = GUNS[item?.typeId] && item.getDynamicProperty("hollow:fit");
  return raw ? raw.split(",") : [];
};
export const magOf = (item) => item.getDynamicProperty("hollow:mag") ?? 0;
const uidOf = (item) => item.getDynamicProperty("hollow:uid");

/** Base numbers with whatever is bolted on. */
export function specOf(item) {
  const s = { pellets: 1, aim: 0.7, quiet: 1, ...GUNS[item.typeId] };
  for (const f of fitsOf(item).map((id) => FITTINGS[id])) {
    s.aim = f.aim ?? s.aim;
    s.zoom = f.zoom ?? s.zoom;
    s.quiet = f.quiet ?? s.quiet;
    s.dmg *= f.dmg ?? 1;
    s.mag = Math.round(s.mag * (f.mag ?? 1));
    s.reload = Math.round(s.reload * (f.reload ?? 1));
  }
  return s;
}

function label(item) {
  item.setLore(fitsOf(item).map((id) => ({ rawtext: [{ text: "§r§7+ " }, nameOf(id)] })));
}

/** Finds the gun by its serial, wherever the player moved it. */
function locate(player, uid, slot) {
  const bag = inventoryOf(player);
  if (!bag) return undefined;
  for (const i of [slot, ...Array(bag.size).keys()]) {
    const s = bag.getItem(i);
    if (GUNS[s?.typeId] && uidOf(s) === uid) return { bag, slot: i, item: s };
  }
  return undefined;
}

/** Applies a finished burst to an item. @returns false when the gun wore out */
function settle(item, burst) {
  item.setDynamicProperty("hollow:mag", burst.mag);
  const d = item.getComponent("minecraft:durability");
  if (!d || !burst.wear) return true;
  if (d.damage + burst.wear >= d.maxDurability) return false;
  d.damage += burst.wear;
  return true;
}

export function release(player) {
  const b = triggers.get(player.id);
  if (!b) return;
  triggers.delete(player.id);
  if (!b.fired) return;
  const at = locate(player, b.uid, b.slot);
  if (at) {
    if (settle(at.item, b)) at.bag.setItem(at.slot, at.item);
    else { at.bag.setItem(at.slot); player.dimension.playSound("random.break", player.location); }
    return;
  }
  // thrown away mid-burst: correct the one on the ground
  for (const e of player.dimension.getEntities({ type: "minecraft:item", location: player.location, maxDistance: 12 })) {
    const item = e.getComponent("minecraft:item")?.itemStack;
    if (!item || !GUNS[item.typeId] || uidOf(item) !== b.uid) continue;
    const { location, dimension } = e;
    e.remove();
    if (settle(item, b)) dimension.spawnItem(item, location);
    return;
  }
}

export function squeeze(player) {
  const item = held(player);
  if (!GUNS[item?.typeId] || !uidOf(item) || reloads.has(player.id)) return;
  if (townAt(player.location)) { player.onScreenDisplay.setActionBar(t("hollow.town.peace")); return; }
  release(player);
  if (magOf(item) <= 0 && !isCreative(player)) {
    player.dimension.playSound("hollow.gun.dry", player.location);
    startReload(player);
    return;
  }
  triggers.set(player.id, { player, uid: uidOf(item), slot: player.selectedSlotIndex, mag: magOf(item), wear: 0, fired: 0, spec: specOf(item) });
  pull(triggers.get(player.id));
}

function pull(b) {
  const { player, spec } = b, now = system.currentTick;
  const c = cooling.get(player.id) ?? { ready: 0, bloom: 0, tick: now };
  if (now < c.ready || (b.fired && !spec.auto)) return;
  if (b.mag <= 0 && !isCreative(player)) { release(player); player.dimension.playSound("hollow.gun.dry", player.location); startReload(player); return; }
  c.bloom = Math.max(0, c.bloom - (now - c.tick) * 0.12);
  shoot(player, spec, c.bloom);
  cooling.set(player.id, { ready: now + spec.rate, bloom: Math.min(3, c.bloom + spec.kick * 2.2), tick: now });
  b.fired++;
  if (isCreative(player)) return;
  b.mag--;
  b.wear++;
}

/** Nudges a unit vector by up to `deg` degrees, denser in the middle. */
export function scatterDir(d, deg) {
  const r = Math.tan((deg * Math.PI) / 180) * Math.random(), a = Math.random() * Math.PI * 2;
  const flat = Math.hypot(d.x, d.z) || 1e-6;
  const right = { x: -d.z / flat, z: d.x / flat };
  const up = { x: (-d.x / flat) * d.y, y: flat, z: (-d.z / flat) * d.y };
  const c = Math.cos(a) * r, s = Math.sin(a) * r;
  const v = { x: d.x + right.x * c + up.x * s, y: d.y + up.y * s, z: d.z + right.z * c + up.z * s };
  const n = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / n, y: v.y / n, z: v.z / n };
}

const along = (o, d, n) => ({ x: o.x + d.x * n, y: o.y + d.y * n, z: o.z + d.z * n });
const fx = (dim, id, at) => { try { dim.spawnParticle(id, at); } catch { /* past the loaded area */ } };

function shoot(player, spec, bloom) {
  const dim = player.dimension, eye = player.getHeadLocation(), look = player.getViewDirection();
  const v = player.getVelocity(), moving = Math.hypot(v.x, v.z) > 0.08 || !player.isOnGround;
  const spread = (spec.spread + bloom) * (player.isSneaking ? spec.aim : 1) * (moving ? 1.5 : 1);
  const hits = new Map();
  let blocked;
  for (let i = 0; i < spec.pellets; i++) {
    const dir = scatterDir(look, spread);
    let reach = spec.range;
    const wall = dim.getBlockFromRay(eye, dir, { maxDistance: spec.range, includePassableBlocks: false });
    if (wall) {
      const f = wall.faceLocation, b = wall.block.location;
      reach = Math.hypot(b.x + f.x - eye.x, b.y + f.y - eye.y, b.z + f.z - eye.z);
    }
    const first = dim.getEntitiesFromRay(eye, dir, { maxDistance: reach, excludeTypes: ["minecraft:item", "minecraft:xp_orb"], excludeFamilies: ["hollow_machine"] })
      .filter((h) => h.entity.id !== player.id && h.distance <= reach && h.entity.getComponent("minecraft:health"))
      .sort((a, b) => a.distance - b.distance)[0];
    const end = first ? first.distance : reach;
    const fade = end <= spec.near ? 1 : 1 - 0.55 * Math.min(1, (end - spec.near) / (spec.range - spec.near));
    if (first) {
      const at = along(eye, dir, end), head = first.entity.getHeadLocation();
      const crit = at.y > head.y - 0.22;
      const h = hits.get(first.entity.id) ?? { entity: first.entity, dmg: 0, crit: false };
      h.dmg += spec.dmg * fade * (crit ? 1.8 : 1);
      h.crit ||= crit;
      hits.set(first.entity.id, h);
    } else if (wall) {
      blocked ??= wall.block;
      fx(dim, "hollow:chip", along(eye, dir, reach - 0.05));
      dent(wall.block, spec.dmg * fade);
    }
    if (i < 3) for (let s = 3 + Math.random() * 2; s < Math.min(end, 40); s += 4) fx(dim, "hollow:tracer", along(eye, dir, s));
  }
  let struck = false, crit = false;
  for (const h of hits.values()) if (wound(h.entity, h.dmg, player)) { struck = true; crit ||= h.crit; }
  if (struck) player.playSound("hollow.gun.hit", { pitch: crit ? 1.5 : 1, volume: 0.7 });
  if (blocked) dim.playSound("hollow.gun.chip", blocked.center(), { pitch: 0.9 + Math.random() * 0.3, volume: 0.6 });
  fx(dim, "hollow:muzzle", along({ ...eye, y: eye.y - 0.15 }, look, 1.1));
  dim.playSound(`hollow.gun.${spec.sound}`, eye, { volume: spec.quiet, pitch: (spec.quiet < 1 ? 1.25 : 1) * (0.96 + Math.random() * 0.08) });
  const k = spec.kick * (player.isSneaking ? 0.65 : 1);
  player.camera.addShake({ duration: 0.12, intensity: k, type: CameraShakeType.Rotational });
}

/** Fast guns outrun the half second of hurt immunity, so the rest is held back and paid out after it. */
export function wound(entity, amount, by) {
  if (!entity.isValid) return false;
  if (entity.hasTag("hollow_fuse")) { entity.setDynamicProperty("hollow:left", 0); return true; } // a bullet settles it
  if (entity.typeId === "minecraft:player" && (!world.gameRules.pvp || isCreative(entity) || townAt(entity.location))) return false;
  const w = wounds.get(entity.id);
  if (w) { w.amount += amount; w.by = by; return true; }
  const ok = entity.applyDamage(amount, { cause: EntityDamageCause.entityAttack, damagingEntity: by });
  wounds.set(entity.id, { entity, by, amount: ok ? 0 : amount, free: system.currentTick + 10 });
  return true;
}

function dent(block, dmg) {
  if (block.typeId !== "hollow:drum" && block.typeId !== "hollow:drum_tar") return;
  const { x, y, z } = block.location, k = `${x} ${y} ${z}`, total = (dents.get(k) ?? 0) + dmg;
  if (total < 14) { dents.set(k, total); return; }
  dents.delete(k);
  const table = block.typeId.slice(7), { dimension } = block, at = block.center();
  block.setType("minecraft:air");
  emptied({ x, y, z });
  dimension.playSound("dig.copper", at, { pitch: 0.6 });
  spill(dimension, at, table);
}

export function startReload(player) {
  const item = held(player);
  if (!GUNS[item?.typeId] || !uidOf(item) || reloads.has(player.id)) return false;
  release(player);
  const live = held(player);
  if (!live) return false;
  const spec = specOf(live);
  if (magOf(live) >= spec.mag) return false;
  if (count(inventoryOf(player), spec.ammo) < 1) {
    player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§c" }, t("hollow.gun.none"), { text: " " }, nameOf(spec.ammo)] });
    return false;
  }
  reloads.set(player.id, { slot: player.selectedSlotIndex, uid: uidOf(live), left: spec.reload, total: spec.reload });
  player.dimension.playSound("hollow.gun.open", player.location);
  return true;
}

function reloadStep(player) {
  const r = reloads.get(player.id), item = held(player);
  if (!r) return;
  if (player.selectedSlotIndex !== r.slot || !GUNS[item?.typeId] || uidOf(item) !== r.uid) { reloads.delete(player.id); return; }
  if (--r.left > 0) return;
  reloads.delete(player.id);
  const spec = specOf(item), bag = inventoryOf(player);
  const n = Math.min(spec.mag - magOf(item), count(bag, spec.ammo));
  if (n <= 0) return;
  take(bag, spec.ammo, n);
  item.setDynamicProperty("hollow:mag", magOf(item) + n);
  bag.setItem(r.slot, item);
  player.dimension.playSound("hollow.gun.close", player.location);
}

/** Bolts a fitting on, or takes it off. @returns error key */
export function toggleFit(player, id) {
  const bag = inventoryOf(player), slot = player.selectedSlotIndex, item = bag.getItem(slot);
  if (!GUNS[item?.typeId]) return "hollow.err.nogun";
  const on = fitsOf(item);
  if (on.includes(id)) on.splice(on.indexOf(id), 1);
  else {
    if (on.length >= GUN_SLOTS) return "hollow.err.fitfull";
    if (count(bag, id) < 1) return "hollow.err.short";
    take(bag, id, 1);
    on.push(id);
  }
  const removed = fitsOf(item).filter((f) => !on.includes(f));
  item.setDynamicProperty("hollow:fit", on.length ? on.join(",") : undefined);
  const { mag, ammo } = specOf(item), over = magOf(item) - mag;
  if (over > 0) item.setDynamicProperty("hollow:mag", mag);
  label(item);
  bag.setItem(slot, item);
  if (over > 0) give(player, ammo, over);
  for (const f of removed) give(player, f, 1);
  player.playSound("hollow.gun.close");
  return undefined;
}

function unzoom(player) { if (zoomed.delete(player.id)) player.camera.clear(); }

function hud(player) {
  const item = held(player);
  if (!GUNS[item?.typeId]) { unzoom(player); return; }
  if (!uidOf(item)) { // first time anyone holds it
    item.setDynamicProperty("hollow:uid", `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`);
    inventoryOf(player).setItem(player.selectedSlotIndex, item);
    return;
  }
  const spec = specOf(item), r = reloads.get(player.id);
  if (spec.zoom && player.isSneaking && !r) {
    if (!zoomed.has(player.id)) { zoomed.add(player.id); player.camera.setFov({ fov: spec.zoom, easeOptions: { easeTime: 0.15 } }); }
  } else unzoom(player);
  if (pastEdge(player.location) > -MAP.warn) return; // the storm warning matters more
  if (r) {
    const done = Math.floor((1 - r.left / r.total) * 10);
    player.onScreenDisplay.setActionBar(`§6${"|".repeat(done)}§8${"|".repeat(10 - done)}`);
    return;
  }
  const mag = triggers.get(player.id)?.mag ?? magOf(item);
  player.onScreenDisplay.setActionBar(`${mag > spec.mag * 0.25 ? "§f" : "§c"}${mag}§7 / ${spec.mag}   §8${count(inventoryOf(player), spec.ammo)}`);
}

const only = (label, fn) => guard(label, (ev) => { if (GUNS[ev.itemStack?.typeId]) fn(ev.source ?? ev.player); });
world.afterEvents.itemStartUse.subscribe(only("squeeze", squeeze));
world.afterEvents.itemStopUse.subscribe(guard("release", ({ source }) => release(source)));
world.afterEvents.playerSwingStart.subscribe(guard("rack", ({ player, swingSource }) => {
  if (swingSource === EntitySwingSource.Attack || swingSource === EntitySwingSource.Mine) startReload(player);
}));
world.afterEvents.playerHotbarSelectedSlotChange.subscribe(guard("swap", ({ player }) => release(player)));
world.afterEvents.entityDie.subscribe(guard("dead", ({ deadEntity }) => {
  if (deadEntity.typeId !== "minecraft:player") return;
  triggers.delete(deadEntity.id); reloads.delete(deadEntity.id);
}));
world.beforeEvents.playerLeave.subscribe(guard("leave", ({ player }) => {
  const { id } = player;
  for (const m of [triggers, reloads, cooling, zoomed]) m.delete(id);
}));

every(1, "guns", () => {
  for (const [id, b] of [...triggers]) {
    if (!b.player.isValid) triggers.delete(id);
    else if (b.player.selectedSlotIndex !== b.slot) release(b.player);
    else if (b.fired && b.spec.auto) pull(b);
  }
  for (const [id, w] of [...wounds]) {
    if (system.currentTick < w.free) continue;
    if (!w.entity.isValid || !w.amount) { wounds.delete(id); continue; }
    w.entity.applyDamage(w.amount, { cause: EntityDamageCause.entityAttack, damagingEntity: w.by?.isValid ? w.by : undefined });
    w.amount = 0;
    w.free = system.currentTick + 10;
  }
  if (reloads.size) for (const p of world.getPlayers()) reloadStep(p);
});
every(4, "hud", () => { for (const p of world.getPlayers()) hud(p); });
