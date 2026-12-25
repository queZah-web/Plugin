// Charges, fire and what they do to a base.
import { world, system, EntityDamageCause } from "@minecraft/server";
import { RAID } from "./config.js";
import { abandon, alarm, claimAt, crewOnline, paid } from "./claims.js";
import { isDoor, foot, unhang } from "./doors.js";
import { strain, tierOf } from "./hull.js";
import { emptied, isNatural } from "./scatter.js";
import { burst } from "./stall.js";
import { landmarkNear, townAt } from "./sites.js";
import { every, guard, inventoryOf, isCreative, load, now, save, t, take, give } from "./util.js";

const FAMILY = "hollow_charge";
const LEFT = "hollow:left", BY = "hollow:by", HITS = "hollow:hits";
const OUT = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
const SIDES = ["Up", "Down", "North", "South", "West", "East"];
const SOLID = /^minecraft:(bedrock|barrier|end_portal|end_portal_frame|end_gateway|portal|command_block|structure_block|border_block|allow|deny|light_block.*)$/;
const fires = [];
const ready = new Map(); // player id -> tick of the next placement

const harmKey = ({ x, y, z }) => `hollow:h:${x}:${y}:${z}`;
const kindOf = (e) => e.typeId.slice(7);

/** Doors and posts carry no cracks, so their damage is remembered for an hour. @returns true once it is too much */
function wear(at, amount) {
  const old = load(world, harmKey(at), undefined), sum = (old && now() - old.t < 3600 ? old.n : 0) + amount;
  if (sum < 4) { save(world, harmKey(at), { n: sum, t: now() }); return false; }
  world.setDynamicProperty(harmKey(at), undefined);
  return true;
}

/** Hits one block. @returns true when it is gone */
export function batter(block, power) {
  const tier = tierOf(block);
  if (tier) {
    const x = power / RAID.tough[tier - 1], n = Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);
    return n > 0 && strain(block, n);
  }
  if (isDoor(block)) {
    const lo = foot(block), at = lo.location, perm = lo.permutation;
    if (!wear(at, power / RAID.door[lo.typeId.endsWith("bulkhead") ? "bulkhead" : "timber"])) return false;
    unhang(block.dimension, at, perm);
    return true;
  }
  if (block.typeId === "hollow:mooring_post") {
    if (!wear(block.location, power / RAID.post)) return false;
    abandon(block.location);
    block.setType("minecraft:air");
    return true;
  }
  if (block.typeId === "hollow:stall") {
    if (!wear(block.location, power / RAID.post)) return false;
    burst(block);
    return true;
  }
  if (/^hollow:(drum|drum_tar|node_\w+)$/.test(block.typeId)) {
    const at = block.location;
    block.setType("minecraft:air");
    emptied(at);
    return true;
  }
  if (block.isAir || block.isLiquid || block.typeId.startsWith("hollow:") || SOLID.test(block.typeId)) return false;
  if (power < (isNatural(block) ? 3 : 1.5)) return false;
  const { x, y, z } = block.location;
  block.dimension.runCommand(`setblock ${x} ${y} ${z} air destroy`);
  return true;
}

const hollow = (b) => !b || b.isAir || b.isLiquid;

/** @param centre where the blast sits, just off the surface it was set on */
export function blast(dim, centre, spec, by) {
  const R = Math.ceil(spec.radius), base = { x: Math.floor(centre.x), y: Math.floor(centre.y), z: Math.floor(centre.z) };
  const grid = new Map(), key = (x, y, z) => `${x},${y},${z}`;
  for (let x = -R; x <= R; x++) for (let y = -R; y <= R; y++) for (let z = -R; z <= R; z++) {
    let b; try { b = dim.getBlock({ x: base.x + x, y: base.y + y, z: base.z + z }); } catch { continue; }
    if (!hollow(b)) grid.set(key(b.x, b.y, b.z), b);
  }
  // everything solid in between takes half of what is left
  const cover = (to) => {
    const dx = to.x - centre.x, dy = to.y - centre.y, dz = to.z - centre.z, d = Math.hypot(dx, dy, dz), seen = new Set();
    const goal = key(Math.floor(to.x), Math.floor(to.y), Math.floor(to.z));
    for (let s = 0.25; s < d; s += 0.25) {
      const k = key(Math.floor(centre.x + (dx * s) / d), Math.floor(centre.y + (dy * s) / d), Math.floor(centre.z + (dz * s) / d));
      if (k !== goal && grid.has(k)) seen.add(k);
    }
    return 0.5 ** seen.size;
  };
  // a block with open air on the side of the blast is judged from that air, or walls would shelter themselves
  const exposure = (b) => {
    const c = b.center();
    let best = cover(c);
    for (const a of ["x", "y", "z"]) {
      if (Math.abs(centre[a] - c[a]) < 0.5) continue;
      const n = { ...c, [a]: c[a] + Math.sign(centre[a] - c[a]) };
      if (!grid.has(key(Math.floor(n.x), Math.floor(n.y), Math.floor(n.z)))) best = Math.max(best, cover(n));
    }
    return best;
  };
  const claim = claimAt(centre), shield = claim && paid(claim) && !crewOnline(claim) ? RAID.offline : 1;
  const hits = [];
  for (const b of grid.values()) {
    const c = b.center(), d = Math.hypot(c.x - centre.x, c.y - centre.y, c.z - centre.z);
    if (d > spec.radius) continue;
    // the four blocks next to the charge take it in full, so a breach is always big enough to climb through
    const fall = d <= 1.2 ? 1 : 1 - 0.75 * ((d - 1.2) / Math.max(0.01, spec.radius - 1.2));
    hits.push([b, spec.power * fall * exposure(b) * shield]);
  }
  const reach = spec.radius * 1.8, struck = [];
  for (const e of dim.getEntities({ location: centre, maxDistance: reach, excludeFamilies: ["hollow_machine", "hollow_folk", FAMILY], excludeTypes: ["minecraft:item", "minecraft:xp_orb"] })) {
    const at = e.getHeadLocation(), d = Math.hypot(at.x - centre.x, at.y - centre.y, at.z - centre.z);
    struck.push([e, spec.harm * Math.max(0.15, 1 - d / reach) * cover(at)]);
  }
  let lost = 0, hull = 0;
  const doors = new Set();
  for (const [b, power] of hits) {
    if (!b.isValid || b.isAir) continue;
    if (isDoor(b)) { const f = foot(b); if (!f || doors.has(key(f.x, f.y, f.z))) continue; doors.add(key(f.x, f.y, f.z)); }
    const mine = tierOf(b) || isDoor(b) || b.typeId === "hollow:mooring_post";
    if (batter(b, power)) { lost++; if (mine) hull++; }
  }
  for (const [e, dmg] of struck) {
    if (!e.isValid || dmg < 0.5) continue;
    if (e.typeId === "minecraft:player" && by?.id !== e.id && !world.gameRules.pvp) continue;
    e.applyDamage(dmg, { cause: EntityDamageCause.entityExplosion, damagingEntity: by?.isValid ? by : undefined });
    const dx = e.location.x - centre.x, dz = e.location.z - centre.z, n = Math.hypot(dx, dz) || 1, k = Math.min(1.6, dmg / 9);
    try { e.applyKnockback({ x: (dx / n) * k, z: (dz / n) * k }, k * 0.35); } catch { /* some things do not budge */ }
  }
  dim.playSound(spec.sound, centre, { volume: spec.loud, pitch: 0.95 + Math.random() * 0.1 });
  try { dim.spawnParticle(spec.radius > 3 ? "minecraft:huge_explosion_emitter" : "minecraft:large_explosion", centre); } catch { /* unloaded */ }
  for (const p of dim.getPlayers({ location: centre, maxDistance: spec.radius * 8 })) {
    const d = Math.hypot(p.location.x - centre.x, p.location.z - centre.z);
    p.camera.addShake({ duration: 0.5, intensity: Math.max(0.1, 0.9 * (1 - d / (spec.radius * 8))), type: "Positional" });
  }
  if (claim) alarm(claim, spec.name, hull);
  return { lost, hull };
}

/** @returns error key */
export function setCharge(player, kind, block, face) {
  const dim = player.dimension, spec = RAID.charges[kind];
  if (dim.id !== "minecraft:overworld") return "hollow.err.overworld";
  if (hollow(block)) return "hollow.err.nowall";
  if (kind === "depth_charge" && face !== "Up") return "hollow.err.flat";
  if (landmarkNear(block.location, RAID.wreckGap)) return "hollow.err.wreck";
  const [x, y, z] = OUT[face], c = block.center();
  // the model is centred 0.3 above the entity's feet
  const at = kind === "limpet" ? { x: c.x + x * 0.55, y: c.y + y * 0.55 - (y === 1 ? 0.05 : 0.3), z: c.z + z * 0.55 } : { x: c.x, y: block.y + 1, z: c.z };
  if (!hollow(dim.getBlock({ x: c.x + x, y: c.y + y, z: c.z + z }))) return "hollow.err.blocked";
  if (!isCreative(player) && !take(inventoryOf(player), `hollow:${kind}`, 1)) return "hollow.err.short";
  const e = dim.spawnEntity(`hollow:${kind}`, at);
  e.addTag("hollow_fuse");
  e.setDynamicProperty(LEFT, spec.fuse);
  e.setDynamicProperty(BY, player.id);
  if (kind === "limpet") e.setProperty("hollow:side", SIDES.indexOf(face));
  dim.playSound("hollow.gun.close", at, { pitch: 0.7 });
  return undefined;
}

export function detonate(e) {
  const { dimension } = e, spec = RAID.charges[kindOf(e)], l = e.location, id = e.getDynamicProperty(BY);
  const centre = { x: l.x, y: l.y + 0.3, z: l.z };
  e.remove();
  return blast(dimension, centre, spec, world.getPlayers().find((p) => p.id === id));
}

every(5, "fuses", () => {
  let dim; try { dim = world.getDimension("overworld"); } catch { return; }
  for (const e of dim.getEntities({ families: [FAMILY] })) {
    if (!e.isValid) continue; // an earlier blast in this pass
    const left = (e.getDynamicProperty(LEFT) ?? RAID.charges[kindOf(e)].fuse) - 5;
    if (left <= 0) { detonate(e); continue; }
    e.setDynamicProperty(LEFT, left);
    const gap = left > 100 ? 20 : left > 40 ? 10 : 5;
    if (left % gap === 0) dim.playSound("hollow.gun.beep", e.location, { pitch: left > 40 ? 1 : 1.3, volume: 1.5 });
  }
});

// Three good knocks and a charge comes off again, for whoever is brave enough.
world.afterEvents.entityHitEntity.subscribe(guard("pry", ({ damagingEntity, hitEntity }) => {
  if (damagingEntity.typeId !== "minecraft:player" || !hitEntity.isValid || !hitEntity.hasTag("hollow_fuse")) return;
  const n = (hitEntity.getDynamicProperty(HITS) ?? 0) + 1, need = RAID.charges[kindOf(hitEntity)].pry;
  if (n < need) {
    hitEntity.setDynamicProperty(HITS, n);
    hitEntity.dimension.playSound("hollow.gun.chip", hitEntity.location, { pitch: 0.6 + n * 0.15 });
    damagingEntity.onScreenDisplay.setActionBar(t("hollow.raid.pry", need - n));
    return;
  }
  const id = hitEntity.typeId;
  hitEntity.dimension.playSound("hollow.gun.open", hitEntity.location);
  hitEntity.remove();
  give(damagingEntity, id, 1);
  damagingEntity.onScreenDisplay.setActionBar(t("hollow.raid.pried"));
}));

/** Burning tar: eats timber, leaves stone and iron alone. */
export function ignite(dim, at, by) {
  if (townAt(at)) return; // no fires in town
  fires.push({ dim, at: { ...at }, by, left: RAID.fire.seconds });
  dim.playSound("random.glass", at, { pitch: 0.7 });
  dim.playSound("mob.ghast.fireball", at, { pitch: 0.8, volume: 0.6 });
  if (fires.length > 40) fires.shift();
}
export function burn(f) {
  const { dim, at, by } = f, R = RAID.fire.radius, r = Math.ceil(R);
  let lost = 0, touched = false;
  const done = new Set();
  for (let x = -r; x <= r; x++) for (let y = -r; y <= r; y++) for (let z = -r; z <= r; z++) {
    if (Math.hypot(x, y, z) > R) continue;
    let b; try { b = dim.getBlock({ x: at.x + x, y: at.y + y, z: at.z + z }); } catch { continue; }
    if (hollow(b)) continue;
    const door = b.typeId === "hollow:door_timber";
    if (tierOf(b) !== 1 && !door) continue;
    if (door) { const k = foot(b); if (!k || done.has(k.y)) continue; done.add(k.y); }
    touched = true;
    const c = claimAt(b.location), shield = c && paid(c) && !crewOnline(c) ? RAID.offline : 1;
    if (batter(b, RAID.fire.power * shield)) lost++;
  }
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * 6.28, d = Math.random() * R;
    try { dim.spawnParticle(i % 4 ? "minecraft:basic_flame_particle" : "minecraft:basic_smoke_particle", { x: at.x + Math.cos(a) * d, y: at.y + 0.2 + Math.random(), z: at.z + Math.sin(a) * d }); } catch { break; }
  }
  for (const e of dim.getEntities({ location: at, maxDistance: R + 0.5, excludeFamilies: ["hollow_machine", FAMILY], excludeTypes: ["minecraft:item", "minecraft:xp_orb"] })) {
    if (e.typeId === "minecraft:player" && (isCreative(e) || (!world.gameRules.pvp && by?.id !== e.id))) continue;
    e.setOnFire(3, true);
  }
  dim.playSound("fire.fire", at, { volume: 1 });
  const c = touched && claimAt(at);
  if (c) alarm(c, "tar_pot", lost);
  return lost;
}
every(20, "fire", () => {
  for (let i = fires.length - 1; i >= 0; i--) {
    burn(fires[i]);
    if (--fires[i].left <= 0) fires.splice(i, 1);
  }
});
world.afterEvents.projectileHitBlock.subscribe(guard("pot", ({ projectile, dimension, location, source }) => {
  if (projectile?.typeId === "hollow:tar_pot") ignite(dimension, location, source);
}));
world.afterEvents.projectileHitEntity.subscribe(guard("pot", ({ projectile, dimension, location, source }) => {
  if (projectile?.typeId === "hollow:tar_pot") ignite(dimension, location, source);
}));

export const itemComponents = {
  "hollow:charge": {
    onUseOn: guard("charge", ({ source, block, blockFace, itemStack }) => {
      if ((ready.get(source.id) ?? 0) > system.currentTick) return;
      ready.set(source.id, system.currentTick + 10);
      const err = setCharge(source, itemStack.typeId.slice(7), block, blockFace);
      if (err) source.onScreenDisplay.setActionBar({ rawtext: [{ text: "§c" }, t(err)] });
    }),
  },
};
world.afterEvents.playerLeave.subscribe(({ playerId }) => ready.delete(playerId));
