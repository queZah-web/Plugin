// Working shadows: they walk to a block, swing the right tool, and send what
// they gather to the owner's System Inventory (or bag).
//
// Walking: an invisible marker entity stands where the shadow should go and
// the shadow "attacks" it, so the game's own path finding moves it. If it
// gets stuck it sinks into its shadow and rises at the spot instead.
//
// Cost: one block search per work spot (native, limited), then a small step
// every 4 ticks per worker. Nothing runs while no shadow works.
import { BlockTypes, BlockVolume, ItemStack, MolangVariableMap, Player, system, world } from "@minecraft/server";
import { getData, markDirty } from "../data.js";
import { isProtected } from "../state.js";
import { flash } from "../stats.js";
import { capacityFor, depositToVault } from "../vault/storage.js";
import { prettyId } from "../vault/items.js";
import { entityOf, findRecord, recall, summonedList } from "./army.js";
import { isPlain, updateCombatMode } from "./gear.js";
import {
  CROPS, ENDLESS, feel, FORBIDDEN, hardness, isLeaf, isLog, isSoil, JOBS, LEASH, naturalTier, saplingOf, SEARCH, TIER_NAMES, tierNeeded, tierOf, toolFor, WORK_RADIUS,
} from "./jobs.js";
import { roomNear, standNear, touchesBuild, touchesLava, tunnel } from "./space.js";
import { applyMode, applyOrder, effectiveMode, provoke } from "./targeting.js";
import { drawTool, sheathe } from "./tools.js";

const MARKER = "sl:work_marker";
const POSE = "sl:work"; // entity property: 0 none, 1 swinging, 2 bending down
const STEP = 4;

/** entity.id -> worker */
const workers = new Map();
/** site key -> site (shared by the shadows of one order) */
const sites = new Map();

const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2;
const mid = (p) => ({ x: p.x + 0.5, y: p.y, z: p.z + 0.5 });
const feetOf = (e) => ({ x: Math.floor(e.location.x), y: Math.floor(e.location.y + 0.3), z: Math.floor(e.location.z) });
const setPose = (w, v) => {
  if (w.pose === v) return;
  w.pose = v;
  try {
    w.e.setProperty(POSE, v);
  } catch {}
};

// ---------------------------------------------------------------- orders
export const isWorking = (s) => !!s.work;
export const workLabel = (s) => (s.work ? (s.work.job === "TARGET" ? prettyId(s.work.block) : JOBS[s.work.job].label) : "NONE");

/** Block the player looks at, if shadows may gather it. */
export function targetBlock(player) {
  try {
    const id = player.getBlockFromViewDirection({ maxDistance: 24, includeLiquidBlocks: false })?.block.typeId;
    return id && !FORBIDDEN.test(id) ? id : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Sends summoned shadows to work around the owner.
 * @param {string[]|undefined} sids shadow ids, or undefined = every summoned shadow
 * @returns {string|undefined} error
 */
export function startWork(player, sids, job, block) {
  const mode = String(player.getGameMode()).toLowerCase();
  if (mode === "adventure" || mode === "spectator") return "Shadows can't gather in this game mode.";
  if (isProtected(player.location, player.dimension.id)) return "Nothing can be gathered here.";
  if (job === "TARGET" && !block) return "Look at a block first.";
  const list = summonedList(player).filter(([s]) => !sids || sids.includes(s.id));
  if (!list.length) return "Summon the shadow first.";
  const l = player.location;
  const c = { x: Math.floor(l.x), y: Math.floor(l.y + 0.3), z: Math.floor(l.z) };
  const key = `${player.id}|${job}|${block ?? ""}|${c.x},${c.y},${c.z}|${player.dimension.id}`;
  let site = sites.get(key);
  if (!site) sites.set(key, (site = { key, job, block, c, dim: player.dimension.id, owner: player.id, queue: [], scanAt: 0, broke: 1, claimed: new Set() }));
  Object.assign(site, { told: false, weak: false, broke: 1, scanAt: 0, queue: [] }); // a new order always looks again
  for (const [s, e] of list) {
    if (workers.has(e.id)) endWork(player, s, e);
    delete s.guard;
    s.work = { job, block };
    try {
      e.triggerEvent("sl:work_on"); // no strolling, following or hunting: only the work counts
      e.triggerEvent("sl:mode_melee"); // archers put the bow away (unknown event for the others)
    } catch {}
    workers.set(e.id, { e, s, site, owner: player.id, pose: 0 });
  }
  markDirty(player);
  return undefined;
}

/** Back to normal: weapon in hand, follows and fights again. */
export function endWork(player, s, e) {
  const w = e && workers.get(e.id);
  if (w) {
    dropTask(w);
    removeMarker(w);
    workers.delete(e.id);
  }
  const was = !!s.work;
  delete s.work;
  if (!e?.isValid) return was;
  if (was) setPose(w ?? { e }, 0);
  if (s.stow !== undefined || s.shown) sheathe(e, s);
  if (was) {
    try {
      e.triggerEvent("sl:work_off");
    } catch {}
    applyMode(e, effectiveMode(player, s));
    applyOrder(e, s);
    updateCombatMode(e, s);
  }
  markDirty(player);
  return was;
}

export function stopAll(player, sids) {
  let n = 0;
  for (const [s, e] of summonedList(player)) if ((!sids || sids.includes(s.id)) && endWork(player, s, e)) n++;
  deliver(player);
  return n;
}

/** The owner is in a fight: work is over, every worker comes back and attacks the foe. */
export function defend(player, foe) {
  const called = [];
  for (const [s, e] of summonedList(player)) if (workers.has(e.id) && endWork(player, s, e)) called.push([s, e]);
  if (!called.length) return;
  for (const [, e] of called) {
    if (e.dimension.id !== player.dimension.id || dist2(e.location, player.location) > 8 * 8) recall(player, e);
  }
  // One tick later they stand beside the owner and can lock on.
  system.runTimeout(() => {
    if (!foe.isValid || !player.isValid) return;
    for (const [s, e] of called) if (e.isValid && !s.work && (!(foe instanceof Player) || effectiveMode(player, s) === "PVP")) provoke(e, foe);
  }, 2);
  void deliver(player);
  flash(player, "§5Shadows: §cwork stopped §7- protecting you!", 60);
}

world.afterEvents.entityHurt.subscribe(({ damageSource, hurtEntity }) => {
  if (!workers.size) return;
  const foe = damageSource.damagingEntity;
  if (!foe?.isValid || !hurtEntity.isValid || foe.id === hurtEntity.id) return;
  const busy = (x) => x instanceof Player && [...workers.values()].some((w) => w.owner === x.id);
  const own = (x, player) => x.typeId === MARKER || summonedList(player).some(([, e]) => e.id === x.id);
  if (busy(hurtEntity) && !own(foe, hurtEntity)) defend(hurtEntity, foe);
  if (busy(foe) && !own(hurtEntity, foe) && hurtEntity.typeId !== "minecraft:armor_stand") defend(foe, hurtEntity);
});

// ---------------------------------------------------------------- finding work
function known(types) {
  return types.filter((t) => {
    try {
      return !!BlockTypes.get(t);
    } catch {
      return false;
    }
  });
}

/** Closest matching blocks around the work spot. */
function scan(site) {
  const cfg = SEARCH[site.job];
  const dim = world.getDimension(site.dim);
  const { min, max } = dim.heightRange;
  const c = site.c;
  const y0 = Math.max(min, c.y - cfg.down);
  const y1 = Math.min(max - 1, c.y + cfg.up);
  site.types ??= site.block ? [site.block] : known(cfg.types);
  const R = WORK_RADIUS;
  try {
    const found = dim.getBlocks(new BlockVolume({ x: c.x - R, y: y0, z: c.z - R }, { x: c.x + R, y: y1, z: c.z + R }), { includeTypes: site.types, closest: cfg.limit, location: c }, true);
    site.queue = [...found.getBlockLocationIterator()].map((p) => ({ x: p.x, y: p.y, z: p.z }));
  } catch (err) {
    console.warn(`[SL] work search failed: ${err}`);
    site.queue = [];
  }
}

/** A whole tree from one of its logs, or undefined if it isn't a natural one. */
function treeAt(dim, start) {
  const seen = new Set();
  const logs = [];
  const todo = [start];
  let leaves = 0;
  const key = (p) => `${p.x},${p.y},${p.z}`;
  seen.add(key(start));
  while (todo.length && logs.length < 160) {
    const p = todo.pop();
    logs.push(p);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const q = { x: p.x + dx, y: p.y + dy, z: p.z + dz };
      const k = key(q);
      if (seen.has(k)) continue;
      seen.add(k);
      const id = dim.getBlock(q)?.typeId;
      if (!id) continue;
      if (isLog(id)) todo.push(q);
      else if (isLeaf(id) && dim.getBlock(q).permutation.getState("persistent_bit") !== true) leaves++;
    }
  }
  if (leaves < 4) return undefined; // a house or a log pile, not a tree
  logs.sort((a, b) => a.y - b.y);
  return logs;
}

/** Turns a found block into a task, or undefined if it can't be done. */
function plan(w, t) {
  const { site, s, e } = w;
  const dim = e.dimension;
  const b = dim.getBlock(t);
  if (!b || !site.types.includes(b.typeId) || isProtected(t, dim.id)) return undefined;
  const id = b.typeId;
  const from = feetOf(e);

  if (site.job === "WOOD") {
    const logs = treeAt(dim, t);
    if (!logs) return undefined;
    const base = logs[0];
    if (logs.some((p) => site.claimed.has(`${p.x},${p.y},${p.z}`)) || logs.slice(0, 8).some((p) => touchesBuild(dim, p))) return undefined;
    const stand = standNear(dim, base, from);
    return stand && { digs: [{ ...base, stand }], fell: logs.slice(1), sapling: logs.filter((p) => p.y === base.y).length === 1 ? saplingOf(id) : undefined, claim: logs };
  }
  if (site.job === "FARM") {
    const crop = CROPS[id];
    if (crop && (b.permutation.getState(crop.state) ?? 0) < crop.ripe) return undefined;
    if (id === "minecraft:reeds" && (b.below()?.typeId !== id || b.above()?.typeId === id)) return undefined; // top pieces first, the root stays
    if (/melon_block|pumpkin$/.test(id) && ![b.north(), b.south(), b.east(), b.west()].some((n) => /(melon|pumpkin)_stem$/.test(n?.typeId ?? ""))) return undefined;
    const low = id === "minecraft:reeds" ? { ...t, y: t.y - 1 } : t;
    const stand = standNear(dim, low, from);
    return stand && { digs: [{ ...t, stand, crop }], claim: [t] };
  }
  const need = tierNeeded(id);
  if (need > strength(s, toolFor(id))) {
    site.weak = true;
    return undefined;
  }
  if (site.job !== "TARGET" && touchesBuild(dim, t)) return undefined;
  if (touchesLava(dim, t)) return undefined;
  if (dim.getPlayers({ location: mid({ ...t, y: t.y + 1 }), maxDistance: 1.6 }).length) return undefined; // not from under someone's feet
  const stand = standNear(dim, t, from);
  if (stand) return { digs: [{ ...t, stand }], claim: [t] };
  if (site.job !== "ORE") return undefined;
  const way = tunnel(dim, from, t);
  if (!way) return undefined;
  const end = way.length ? way[way.length - 1] : undefined;
  return { digs: [...way, { ...t, stand: end ? { x: end.x, y: end.y, z: end.z } : from }], claim: [t] };
}

/** Best tier this shadow can work with for a tool kind. */
const strength = (s, kind) => Math.max(naturalTier(s.grade), s.tools?.[kind] ? tierOf(s.tools[kind].id) : 0);

/** Next task for a worker: "none" = nothing left, undefined = still looking. */
function claim(w, owner) {
  const { site } = w;
  const here = w.e.location;
  const now = system.currentTick;
  if (site.job === "LOOT") {
    if (now < site.scanAt) return undefined;
    site.scanAt = now + 10;
    for (const it of w.e.dimension.getEntities({ type: "minecraft:item", location: site.c, maxDistance: WORK_RADIUS })) {
      if (site.claimed.has(it.id) || dist2(it.location, owner.location) < 6 || isProtected(it.location, w.e.dimension.id)) continue;
      const p = { x: Math.floor(it.location.x), y: Math.floor(it.location.y + 0.3), z: Math.floor(it.location.z) };
      site.claimed.add(it.id);
      return { digs: [{ ...p, stand: p, item: it }], claim: [], itemId: it.id };
    }
    return undefined;
  }
  if (!site.queue.length) {
    if (now < site.scanAt) return undefined;
    // Search again only if something changed since the last search.
    if (!site.broke && !ENDLESS.has(site.job)) return "none";
    site.broke = 0;
    site.scanAt = now + (ENDLESS.has(site.job) ? 200 : 40);
    scan(site);
    if (!site.queue.length) return ENDLESS.has(site.job) ? undefined : "none";
  }
  // The closest one to the shadow itself, so it never runs back and forth.
  site.queue.sort((a, b) => dist2(b, here) - dist2(a, here));
  for (let i = 0; i < 12 && site.queue.length; i++) {
    const t = site.queue.pop();
    if (site.claimed.has(`${t.x},${t.y},${t.z}`)) continue;
    const task = plan(w, t);
    if (!task) continue;
    for (const p of task.claim) site.claimed.add(`${p.x},${p.y},${p.z}`);
    return task;
  }
  return undefined;
}

function dropTask(w) {
  if (!w.task) return;
  for (const p of w.task.claim) w.site.claimed.delete(`${p.x},${p.y},${p.z}`);
  if (w.task.itemId) w.site.claimed.delete(w.task.itemId);
  w.task = undefined;
  w.hit = undefined;
  w.goal = undefined;
}

// ---------------------------------------------------------------- moving
function removeMarker(w) {
  try {
    if (w.marker?.isValid) w.marker.remove();
  } catch {}
  w.marker = undefined;
}

/** Leads the shadow to a place (or keeps it turned to its work). */
function lead(w, p) {
  const now = system.currentTick;
  if (!w.marker?.isValid) {
    w.marker = w.e.dimension.spawnEntity(MARKER, p);
    w.called = 0;
  } else if (dist2(w.marker.location, p) > 0.05) w.marker.teleport(p);
  if (now - (w.called ?? 0) >= 20 && targetOf(w.e)?.id !== w.marker.id) {
    w.called = now;
    provoke(w.e, w.marker);
  }
}
function targetOf(e) {
  try {
    const t = e.target;
    return t?.isValid ? t : undefined;
  } catch {
    return undefined;
  }
}

/** Sinks into the ground and rises somewhere else. */
export function shadowStep(e, to, face) {
  try {
    e.dimension.playSound("mob.endermen.portal", e.location, { volume: 0.25, pitch: 0.6 });
    e.teleport(to, face ? { facingLocation: face } : undefined);
    e.playAnimation("animation.sl.army.rise");
  } catch {}
}

function face(e, p) {
  const l = e.location;
  const dx = p.x + 0.5 - l.x, dz = p.z + 0.5 - l.z;
  try {
    e.setRotation({ x: Math.max(-40, Math.min(40, (-Math.atan2(p.y + 0.5 - l.y - 1.4, Math.hypot(dx, dz)) * 180) / Math.PI)), y: (-Math.atan2(dx, dz) * 180) / Math.PI });
  } catch {}
}

// ---------------------------------------------------------------- breaking
const virtual = new Map();
/** Stands in for a tool when a shadow works with its own strength. */
function ownStrength(kind, tier) {
  const id = `minecraft:${TIER_NAMES[tier]}_${kind}`;
  if (!virtual.has(id)) virtual.set(id, new ItemStack(id, 1));
  return virtual.get(id);
}

function speedOf(s, tool) {
  let v = 1.1 + s.grade * 0.15 + s.level * 0.005;
  if (!tool) return v;
  let eff = 0;
  try {
    eff = tool.getComponent("minecraft:enchantable")?.getEnchantments().find((x) => x.type.id.endsWith("efficiency"))?.level ?? 0;
  } catch {}
  return v + 0.6 + Math.max(0, tierOf(tool.typeId)) * 0.45 + (/golden_/.test(tool.typeId) ? 1.6 : 0) + eff * 0.35;
}

function dust(dim, p, color) {
  try {
    const m = new MolangVariableMap();
    m.setColorRGB("variable.color", { red: ((color >> 16) & 255) / 255, green: ((color >> 8) & 255) / 255, blue: (color & 255) / 255 });
    dim.spawnParticle("sl:chips", { x: p.x + 0.5, y: p.y + 0.5, z: p.z + 0.5 }, m);
  } catch {}
}

function gain(player, id, n) {
  if (n <= 0) return;
  const h = (getData(player).haul ??= {});
  h[id] = (h[id] ?? 0) + n;
  markDirty(player);
}

/** Breaks one block, with the drops the tool would give. */
function breakBlock(w, player, p, tool, quiet) {
  const dim = w.e.dimension;
  const b = dim.getBlock(p);
  if (!b || b.isAir || b.isLiquid || FORBIDDEN.test(b.typeId) || isProtected(p, dim.id)) return;
  const id = b.typeId;
  const kind = toolFor(id);
  const [sound, color] = feel(id);
  const need = tierNeeded(id);
  const own = naturalTier(w.s.grade);
  const real = tool && (kind === undefined || tool.typeId.endsWith(`_${kind}`)) && tierOf(tool.typeId) >= need ? tool : ownStrength(kind, own);
  let drops, failed = false;
  try {
    drops = world.getLootTableManager().generateLootFromBlock(b, real) ?? []; // undefined = too weak a tool
  } catch {
    failed = true;
  }
  if (failed) {
    // Let the game drop the item, LOOT shadows or the owner can pick it up.
    try {
      dim.runCommand(`setblock ${p.x} ${p.y} ${p.z} air destroy`);
    } catch {}
  } else {
    for (const it of drops) gain(player, it.typeId, it.amount);
    b.setType("minecraft:air");
  }
  w.site.broke++;
  if (quiet) return;
  dust(dim, p, color);
  dim.playSound(`dig.${sound}`, p, { volume: 0.8 });
}

function harvest(w, player, dig, tool) {
  const dim = w.e.dimension;
  const b = dim.getBlock(dig);
  if (!b || !dig.crop || !CROPS[b.typeId]) return;
  let drops;
  try {
    drops = world.getLootTableManager().generateLootFromBlock(b, tool);
  } catch {}
  let seeds = dig.crop.seed ? 1 : 0; // one goes back into the ground
  for (const it of drops ?? []) {
    let n = it.amount;
    if (it.typeId === dig.crop.seed && seeds) {
      n--;
      seeds--;
    }
    gain(player, it.typeId, n);
  }
  b.setPermutation(b.permutation.withState(dig.crop.state, dig.crop.reset));
  dust(dim, dig, 0x8fbf4a);
  dim.playSound("dig.grass", dig, { volume: 0.7 });
}

function pickUp(w, player, dig) {
  const bag = player.getComponent("minecraft:inventory").container;
  for (const it of w.e.dimension.getEntities({ type: "minecraft:item", location: mid(dig), maxDistance: 2.5 })) {
    try {
      const stack = it.getComponent("minecraft:item").itemStack;
      if (isPlain(stack) && !/shulker_box|bundle|potion|arrow|book|map|banner|firework|horn|suspicious/.test(stack.typeId)) {
        it.remove();
        gain(player, stack.typeId, stack.amount);
      } else if (bag.emptySlotsCount > 0) {
        it.remove(); // named, enchanted or special: straight to the owner
        bag.addItem(stack);
      }
    } catch {}
  }
  w.e.dimension.playSound("random.pop", dig, { volume: 0.4 });
}

// ---------------------------------------------------------------- one step of one worker
function step(w, player) {
  const { e, s, site } = w;
  const now = system.currentTick;
  // Under attack: fight first.
  const foe = targetOf(e);
  if (foe && foe.typeId !== MARKER) {
    setPose(w, 0);
    if (s.stow !== undefined) sheathe(e, s);
    w.hit = undefined;
    w.goal = undefined;
    return;
  }
  if (!w.task) {
    if (now < (w.wait ?? 0)) return;
    const task = claim(w, player);
    if (task === "none") return finish(w, player);
    if (!task) {
      setPose(w, 0);
      if (w.marker && now - (w.idle ??= now) > 40) removeMarker(w); // waits on the spot
      w.wait = now + 8;
      return;
    }
    w.idle = undefined;
    w.task = task;
    w.i = 0;
  }
  // The tree comes down.
  if (w.falling) {
    for (let i = 0; i < 6 && w.falling.length; i++) breakBlock(w, player, w.falling.shift(), w.tool, i > 0);
    if (w.falling.length) return;
    w.falling = undefined;
    const base = w.task.digs[0];
    const under = e.dimension.getBlock({ x: base.x, y: base.y - 1, z: base.z });
    const at = e.dimension.getBlock(base);
    if (w.task.sapling && at?.isAir && under && isSoil(under.typeId)) at.setType(w.task.sapling);
    return dropTask(w);
  }
  const dig = w.task.digs[w.i];
  if (!dig) return dropTask(w);

  // Still there?
  const b = dig.item ? undefined : e.dimension.getBlock(dig);
  if (dig.item ? !dig.item.isValid : !b || b.isAir || b.isLiquid) {
    w.hit = w.goal = undefined;
    if (dig.item || !b) return dropTask(w);
    w.i++;
    return;
  }

  // Walk
  const goal = mid(dig.stand);
  const l = e.location;
  const flat = Math.hypot(l.x - goal.x, l.z - goal.z);
  const near = flat < 1.6 && Math.abs(l.y - goal.y) < 1.7;
  if (!near && !w.hit) {
    setPose(w, 0);
    if (w.goal !== dig) {
      w.goal = dig;
      w.best = Infinity;
      w.moved = now;
    }
    const d = flat + Math.abs(l.y - goal.y);
    if (d < w.best - 0.4) {
      w.best = d;
      w.moved = now;
    } else if (now - w.moved > 40) {
      shadowStep(e, goal, { x: dig.x + 0.5, y: dig.y + 0.5, z: dig.z + 0.5 });
      w.moved = now;
      w.best = Infinity;
      return;
    }
    return lead(w, goal);
  }

  // Work
  if (!w.hit) {
    const kind = b ? toolFor(b.typeId) : undefined;
    w.tool = kind ? drawTool(e, s, kind) : undefined;
    const base = b ? hardness(b.typeId) * (w.task.fell ? Math.min(3, 1 + w.task.fell.length * 0.08) : 1) : 8;
    w.hit = { until: now + Math.max(4, base / speedOf(s, w.tool)), next: now };
    setPose(w, dig.item || dig.crop ? 2 : 1);
    lead(w, { x: (goal.x + dig.x + 0.5) / 2, y: goal.y, z: (goal.z + dig.z + 0.5) / 2 });
  }
  if (now >= w.hit.next) {
    w.hit.next = now + 16;
    face(e, dig);
    if (b && !dig.crop) e.dimension.playSound(`hit.${feel(b.typeId)[0]}`, dig, { volume: 0.5 });
  }
  if (now < w.hit.until) return;
  w.hit = undefined;
  if (dig.item) pickUp(w, player, dig);
  else if (dig.crop) harvest(w, player, dig, w.tool);
  else breakBlock(w, player, dig, w.tool);
  if (w.task.fell) w.falling = [...w.task.fell];
  else if (++w.i >= w.task.digs.length) dropTask(w);
}

function finish(w, player) {
  const { site, s, e } = w;
  endWork(player, s, e);
  if (![...workers.values()].some((x) => x.owner === player.id)) void deliver(player);
  if (site.told) return;
  site.told = true;
  player.sendMessage(`§5[Shadow] §7Work finished: no more §f${site.block ? prettyId(site.block) : JOBS[site.job].label} §7within ${WORK_RADIUS} blocks.${site.weak ? " §eSome ores need a better pickaxe (or a higher rank)." : ""}`);
}

// ---------------------------------------------------------------- delivery
const delivering = new Set();
/** playerId -> tick of the last "full" warning */
const fullAt = new Map();

/** Sends the gathered items to the System Inventory or the owner's bag. */
export async function deliver(player, to = getData(player).haulTo ?? "VAULT") {
  const d = getData(player);
  const haul = d.haul;
  if (!haul || !Object.keys(haul).length || delivering.has(player.id)) return false;
  delivering.add(player.id);
  d.haul = {};
  let rest = haul;
  try {
    if (to === "BAG") {
      rest = {};
      const bag = player.getComponent("minecraft:inventory").container;
      for (const [id, count] of Object.entries(haul)) {
        let left = count;
        const max = new ItemStack(id, 1).maxAmount;
        while (left > 0) {
          const n = Math.min(left, max);
          const back = bag.addItem(new ItemStack(id, n));
          left -= n - (back?.amount ?? 0);
          if (back) break;
        }
        if (left > 0) rest[id] = left;
      }
    } else rest = await depositToVault(player, haul, capacityFor(d.level));
  } catch (err) {
    console.warn(`[SL] delivery failed: ${err}`);
  }
  // What did not fit stays in the shadows' hands.
  for (const [id, n] of Object.entries(rest)) d.haul[id] = (d.haul[id] ?? 0) + n;
  if (player.isValid) markDirty(player);
  delivering.delete(player.id);
  if (!player.isValid) return false;
  const got = Object.entries(haul).map(([id, n]) => [id, n - (rest[id] ?? 0)]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
  if (got.length) flash(player, `§5Shadows §7> ${to === "BAG" ? "bag" : "System Inventory"}: ${got.slice(0, 3).map(([id, n]) => `§f${n} ${prettyId(id)}`).join("§7, ")}${got.length > 3 ? ` §7+${got.length - 3}` : ""}`, 60);
  if (Object.keys(rest).length && system.currentTick - (fullAt.get(player.id) ?? -9999) > 2400) {
    fullAt.set(player.id, system.currentTick);
    player.sendMessage(`§5[Shadow] §eYour ${to === "BAG" ? "bag" : "System Inventory"} is full. §7The shadows keep the rest (Shadows > WORK).`);
  }
  return got.length > 0;
}

// ---------------------------------------------------------------- loops
system.runInterval(() => {
  if (!workers.size) return;
  const players = new Map(world.getAllPlayers().map((p) => [p.id, p]));
  for (const [id, w] of workers) {
    const player = players.get(w.owner);
    if (!player || !w.e.isValid) {
      dropTask(w);
      removeMarker(w);
      workers.delete(id);
      if (player) delete w.s.work;
      continue;
    }
    try {
      const { site } = w;
      const away = player.dimension.id !== site.dim || dist2(player.location, site.c) > LEASH * LEASH;
      if (away) {
        endWork(player, w.s, w.e);
        if (!site.told) player.sendMessage("§5[Shadow] §7You went too far: your workers return to you.");
        site.told = true;
      } else step(w, player);
    } catch (err) {
      dropTask(w); // e.g. the chunk is not loaded
      w.hit = w.falling = undefined;
      w.wait = system.currentTick + 40;
      if (!w.warned) console.warn(`[SL] work: ${err}`);
      w.warned = true;
    }
  }
}, STEP);

system.runInterval(() => {
  const used = new Set([...workers.values()].map((w) => w.site));
  for (const [k, site] of sites) if (!used.has(site)) sites.delete(k);
  for (const p of world.getAllPlayers()) if ([...used].some((x) => x.owner === p.id) || Object.keys(getData(p).haul ?? {}).length) deliver(p);
  const mine = new Set([...workers.values()].map((w) => w.marker?.id));
  for (const d of ["overworld", "nether", "the_end"]) {
    try {
      for (const m of world.getDimension(d).getEntities({ type: MARKER })) if (!mine.has(m.id)) m.remove();
    } catch {}
  }
}, 500);
