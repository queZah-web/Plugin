// A mooring post claims the ground around it. Paid ground cannot be touched by strangers and does not rot.
import { world, system, BlockTypes, BlockVolume } from "@minecraft/server";
import { CLAIM, RAID } from "./config.js";
import { give, guard, inventoryOf, count, isCreative, now, overworld, take, every, t } from "./util.js";

let index; // key -> { x, y, z, owner, name, crew: { id: name }, open, until, grace, weight }
const keyOf = ({ x, y, z }) => `hollow:m:${x}:${y}:${z}`;

function all() {
  if (index) return index;
  index = new Map();
  for (const k of world.getDynamicPropertyIds()) {
    if (!k.startsWith("hollow:m:")) continue;
    try { index.set(k, JSON.parse(world.getDynamicProperty(k))); } catch { console.warn(`[hollowtide] unreadable claim ${k}`); }
  }
  return index;
}
export function store(c) {
  all().set(keyOf(c), c);
  world.setDynamicProperty(keyOf(c), JSON.stringify(c));
}
function forget(c) {
  all().delete(keyOf(c));
  world.setDynamicProperty(keyOf(c), undefined);
}

export const postAt = (at) => all().get(keyOf(at));
export function claimAt({ x, y, z }, margin = 0) {
  const R = CLAIM.radius + margin;
  for (const c of all().values()) {
    if (Math.abs(x - c.x) <= R && Math.abs(z - c.z) <= R && y >= c.y - CLAIM.down - margin && y <= c.y + CLAIM.up + margin) return c;
  }
  return undefined;
}
export const paid = (c) => Math.max(c.until, c.grace) > now();
export const isCrew = (c, player) => c.owner === player.id || player.id in c.crew;

/** The claim that keeps this player from touching this spot, if any. */
export function barred(player, at, dimension = player.dimension) {
  if (dimension.id !== "minecraft:overworld" || isCreative(player)) return undefined;
  const c = claimAt(at);
  return c && paid(c) && !isCrew(c, player) ? c : undefined;
}
export const sheltered = (at) => { const c = claimAt(at); return !!c && paid(c); };

/** Lang key of why a post cannot stand here. */
export function refusal(player, at) {
  if (player.dimension.id !== "minecraft:overworld") return "hollow.err.overworld";
  // two claims may never overlap: widen the test by a full claim
  if (claimAt(at, CLAIM.radius + Math.max(CLAIM.up, CLAIM.down))) return "hollow.err.near";
  if ([...all().values()].filter((c) => c.owner === player.id).length >= CLAIM.perPlayer) return "hollow.err.posts";
  return undefined;
}

export function found(player, at) {
  const c = { x: at.x, y: at.y, z: at.z, owner: player.id, name: player.name, crew: {}, open: false, until: 0, grace: now() + CLAIM.grace, weight: CLAIM.minWeight };
  store(c);
  return c;
}
export const abandon = (at) => { const c = postAt(at); if (c) forget(c); return c; };

export const crewOnline = (c) => world.getPlayers().some((p) => isCrew(c, p));
/** Ground that was hit moments ago cannot be patched up yet. */
export const besieged = (c) => !!c && now() - (c.hit ?? 0) < RAID.siege;

const rung = new Map();
/** Writes the watch log and wakes the crew. */
export function alarm(c, what, lost) {
  const live = postAt(c), at = now();
  const last = (c.log ??= [])[0];
  if (last && last[1] === what && at - last[0] < 60) { last[0] = at; last[2] += lost; } else c.log.unshift([at, what, lost]);
  c.log.length = Math.min(c.log.length, 8);
  c.hit = at;
  if (live) store(c); // the post may just have gone up with everything else
  if (at - (rung.get(keyOf(c)) ?? 0) < 15) return;
  rung.set(keyOf(c), at);
  overworld().playSound("block.bell.hit", c, { volume: 4, pitch: 0.7 });
  for (const p of world.getPlayers()) if (isCrew(c, p)) {
    p.sendMessage({ rawtext: [{ text: "§c" }, t("hollow.raid.alarm", `${c.x} ${c.z}`)] });
    p.playSound("block.bell.hit", { pitch: 0.7, volume: 1 });
  }
}

/** Counts hull blocks per tier. Undefined while part of the claim is not loaded. */
export function survey(c) {
  const dim = overworld(), tiers = [0, 0, 0, 0], R = CLAIM.radius;
  try {
    for (let tier = 1; tier <= 4; tier++) for (let y = c.y - CLAIM.down; y <= c.y + CLAIM.up; y += 8) {
      const box = new BlockVolume({ x: c.x - R, y, z: c.z - R }, { x: c.x + R, y: Math.min(y + 7, c.y + CLAIM.up), z: c.z + R });
      tiers[tier - 1] += dim.getBlocks(box, { includeTypes: [`hollow:hull_${tier}`] }, false).getCapacity();
    }
  } catch { return undefined; }
  return tiers;
}

/** Materials for one day. */
export function dues(tiers) {
  const out = {};
  tiers.forEach((n, i) => {
    if (!n) return;
    for (const [id, per] of Object.entries(CLAIM.dues[i])) out[id] = (out[id] ?? 0) + Math.ceil(n * per);
  });
  if (!Object.keys(out).length) out["hollow:timber"] = 4;
  return out;
}

/** Time already paid shrinks when the base outgrows what it was paid for. */
export function reweigh(c, tiers) {
  const w = Math.max(CLAIM.minWeight, tiers.reduce((s, n, i) => s + n * (i + 1), 0));
  if (w === c.weight) return;
  const left = c.until - now();
  if (left > 0 && w > c.weight) c.until = now() + Math.floor((left * c.weight) / w);
  c.weight = w;
  store(c);
}

export function pay(player, c, days) {
  const tiers = survey(c);
  if (!tiers) return "hollow.err.unloaded";
  reweigh(c, tiers);
  const from = Math.max(c.until, now());
  if (from + days * 86400 > now() + CLAIM.maxDays * 86400) return "hollow.err.prepaid";
  const bag = inventoryOf(player), cost = Object.entries(dues(tiers));
  if (cost.some(([id, n]) => count(bag, id) < n * days)) return "hollow.err.short";
  for (const [id, n] of cost) take(bag, id, n * days);
  c.until = from + days * 86400;
  store(c);
  return undefined;
}

every(20 * 60, "claims", () => {
  for (const c of [...all().values()]) {
    if (!overworld().isChunkLoaded(c)) continue;
    let b;
    try { b = overworld().getBlock(c); } catch { continue; }
    if (b && b.typeId !== "hollow:mooring_post") { forget(c); continue; }
    const tiers = survey(c);
    if (tiers) reweigh(c, tiers);
  }
});

const SPREADS = /bucket|flint_and_steel|fire_charge|_door$|_bed$|_sign$|_boat$|_raft$|minecart|seeds$|armor_stand|item_frame|painting|spawn_egg|hollow:(\w+_door|signal_lock)$/;
const STEP = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
world.beforeEvents.playerInteractWithBlock.subscribe(guard("placing", (ev) => {
  const { player, block, blockFace, itemStack } = ev;
  if (!itemStack || (!BlockTypes.get(itemStack.typeId) && !SPREADS.test(itemStack.typeId))) return;
  const [dx, dy, dz] = STEP[blockFace], { x, y, z } = block.location;
  if (!barred(player, block.location) && !barred(player, { x: x + dx, y: y + dy, z: z + dz })) return;
  if (/^hollow:(door_|mooring_post|locker|strongbox|bench)/.test(block.typeId) || block.typeId === "minecraft:chest") return deny(ev, player, block);
  deny(ev, player);
}));

/** A stranger with a block in hand may still knock on a door or open a chest, just not build. */
function deny(ev, player, usable) {
  if (usable && !player.isSneaking) return;
  ev.cancel = true;
  system.run(() => player.isValid && player.onScreenDisplay.setActionBar(t("hollow.claim.barred")));
}

export function dropPost(player, block) {
  abandon(block.location);
  world.setDynamicProperty(`hollow:h:${block.x}:${block.y}:${block.z}`, undefined);
  if (player && !isCreative(player)) give(player, "hollow:mooring_post", 1);
}
