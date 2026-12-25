import { world, system, ItemStack, EntityComponentTypes, EquipmentSlot, GameMode } from "@minecraft/server";

export const now = () => Math.floor(Date.now() / 1000);
export const overworld = () => world.getDimension("overworld");
export const t = (key, ...args) => (!args.length ? { translate: key } : { translate: key, with: { rawtext: args.map((a) => (typeof a === "object" ? a : { text: String(a) })) } });
export const nameOf = (id) => ({ translate: new ItemStack(id).localizationKey });
export const isCreative = (player) => player.getGameMode() === GameMode.Creative;
export const inventoryOf = (e) => e.getComponent(EntityComponentTypes.Inventory)?.container;
export const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** Deterministic 0..1 stream: the same world always washes up the same way. */
export function rng(...ints) {
  let h = 2166136261;
  for (const n of ints) h = Math.imul(h ^ (n | 0), 16777619) ^ (h >>> 13);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let x = Math.imul(h ^ (h >>> 15), 1 | h);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

let seed;
export function mapSeed() {
  if (seed === undefined) {
    seed = world.getDynamicProperty("hollow:seed");
    if (seed === undefined) world.setDynamicProperty("hollow:seed", (seed = Math.floor(Math.random() * 2 ** 31)));
  }
  return seed;
}

export function load(holder, key, fallback) {
  const raw = holder.getDynamicProperty(key);
  if (typeof raw !== "string") return fallback;
  try { return JSON.parse(raw); } catch { return fallback; }
}
export const save = (holder, key, value) => holder.setDynamicProperty(key, JSON.stringify(value));

export function count(container, id) {
  let n = 0;
  for (let i = 0; i < container.size; i++) {
    const s = container.getItem(i);
    if (s?.typeId === id) n += s.amount;
  }
  return n;
}

export function take(container, id, amount) {
  for (let i = 0; i < container.size && amount > 0; i++) {
    const s = container.getItem(i);
    if (s?.typeId !== id) continue;
    const used = Math.min(amount, s.amount);
    amount -= used;
    if (used === s.amount) container.setItem(i);
    else { s.amount -= used; container.setItem(i, s); }
  }
  return amount === 0;
}

export function stacks(id, amount) {
  const out = [];
  while (amount > 0) {
    const s = new ItemStack(id);
    s.amount = Math.min(amount, s.maxAmount);
    amount -= s.amount;
    out.push(s);
  }
  return out;
}

/** Into the backpack; whatever does not fit lands at the player's feet. */
export function give(player, id, amount) {
  const bag = inventoryOf(player);
  for (const s of stacks(id, amount)) {
    const rest = bag.addItem(s);
    if (rest) player.dimension.spawnItem(rest, player.location);
  }
}

export function wear(player, amount = 1) {
  if (isCreative(player)) return;
  const slots = player.getComponent(EntityComponentTypes.Equippable);
  const item = slots.getEquipment(EquipmentSlot.Mainhand);
  const d = item?.getComponent("minecraft:durability");
  if (!d || d.unbreakable) return;
  if (d.damage + amount >= d.maxDurability) {
    slots.setEquipment(EquipmentSlot.Mainhand);
    player.dimension.playSound("random.break", player.location);
    return;
  }
  d.damage += amount;
  slots.setEquipment(EquipmentSlot.Mainhand, item);
}

const ground = new Map();
/** Wrecks and landmarks go up side by side; each one marks its ground first. @returns false if it is taken */
export function reserve(key, x, z, r) {
  for (const [k, g] of ground) if (k !== key && Math.hypot(g.x - x, g.z - z) < g.r + r) return false;
  ground.set(key, { x, z, r });
  return true;
}
export const release = (key) => ground.delete(key);

/** The engine now and then stalls on a few chunks while the next area over loads at once. So: watch the
 *  progress, and give up after 8 s without any. @returns true once all of it is loaded */
export async function openArea(id, opts) {
  const areas = world.tickingAreaManager, { dimension: dim, from, to } = opts;
  if (areas.hasTickingArea(id)) areas.removeTickingArea(id); // left over from a crash
  let done = false;
  const missing = () => {
    let n = 0;
    for (let x = from.x; x < to.x + 16; x += 16) for (let z = from.z; z < to.z + 16; z += 16) if (!dim.isChunkLoaded({ x: Math.min(x, to.x), y: 64, z: Math.min(z, to.z) })) n++;
    return n;
  };
  const watch = async () => {
    for (let still = 0, last = Infinity; still < 16 && !done; still++) {
      await system.waitTicks(10);
      const n = missing();
      if (!n) return true;
      if (n < last) { last = n; still = -1; }
    }
    return done;
  };
  try { return await Promise.race([areas.createTickingArea(id, opts).then(() => true), watch()]); } finally { done = true; }
}
export const closeArea = (id) => { if (world.tickingAreaManager.hasTickingArea(id)) world.tickingAreaManager.removeTickingArea(id); };

/** Runs a generator over many ticks; unlike a bare runJob, a failure reaches the caller. */
export const work = (job) => new Promise((ok, no) => {
  system.runJob((function* () { try { ok(yield* job); } catch (e) { no(e); } })());
});

/** One broken handler must not stop the others. */
export function guard(label, fn) {
  return (...args) => {
    try { return fn(...args); } catch (e) { console.error(`[hollowtide] ${label}: ${e}\n${e?.stack ?? ""}`); }
  };
}
export const every = (ticks, label, fn) => system.runInterval(guard(label, fn), ticks);
