// Big landmarks: where they stand, how they are raised, restocked and manned.
import { world, system, BlockPermutation, BlockTypes } from "@minecraft/server";
import { CHARTER, SITE } from "./config.js";
import { SITES } from "./plans.js";
import { claimAt } from "./claims.js";
import { mapCentre, mapHalf } from "./edge.js";
import { groundAt, LEAVES } from "./scatter.js";
import { nearest as nearestWreck } from "./wreck.js";
import { every, guard, load, mapSeed, now, isCreative, overworld, rng, save, t, release, reserve, work, openArea, closeArea } from "./util.js";

const cache = new Map(), busy = new Set();
const skey = (gx, gz) => `hollow:s:${gx}:${gz}`;
export function site(gx, gz) {
  const k = skey(gx, gz);
  if (!cache.has(k)) cache.set(k, load(world, k, undefined));
  return cache.get(k);
}
const put = (gx, gz, s) => { cache.set(skey(gx, gz), s); save(world, skey(gx, gz), s); };

/** The chartered squares are the same in every world; what lies beyond them is up to the seed. */
export function kindAt(gx, gz) {
  if (Math.abs(gx) <= 2 && Math.abs(gz) <= 2) return CHARTER[gz + 2][gx + 2];
  const x = rng(mapSeed(), gx, gz, 303)();
  return x < 0.4 ? "lighthouse" : x < 0.7 ? "drydock" : "brineworks";
}
/** Squares of the charter that hold one kind. */
export function squaresOf(kind) {
  const out = [];
  CHARTER.forEach((row, z) => row.forEach((k, x) => { if (k === kind) out.push([x - 2, z - 2]); }));
  return out;
}
export function spots(gx, gz) {
  const r = rng(mapSeed(), gx, gz, 77), m = mapCentre(), out = [];
  // near the middle of the square if the ground there allows it, further out if not
  for (let i = 0; i < SITE.tries; i++) {
    const give = Math.min(0.72, 0.2 + i * 0.13), at = (g, c) => Math.floor(c + (g + (r() - 0.5) * give) * SITE.grid);
    out.push({ x: at(gx, m.x), z: at(gz, m.z) });
  }
  return out;
}
export const gridOf = (at) => { const m = mapCentre(); return [Math.floor((at.x - m.x) / SITE.grid + 0.5), Math.floor((at.z - m.z) / SITE.grid + 0.5)]; };
function* around(at) {
  const [gx, gz] = gridOf(at);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) yield [gx + a, gz + b];
}
/** Nearest standing site within `gap` of its walls. */
export function siteNear(at, gap) {
  for (const [gx, gz] of around(at)) {
    const s = site(gx, gz);
    if (s && !s.none && Math.hypot(s.x - at.x, s.z - at.z) < gap + SITES[s.kind].reach[0] * 0.8) return s;
  }
  return undefined;
}
/** Nobody builds on, claims or blows up what belongs to everyone. */
export function landmarkNear(at, gap) {
  const w = nearestWreck(at);
  return (w && w.d < gap) || !!siteNear(at, gap - 8);
}
export function known(at) {
  const out = [];
  for (const [gx, gz] of around(at)) { const s = site(gx, gz); if (s && !s.none) out.push({ ...s, d: Math.hypot(s.x - at.x, s.z - at.z) }); }
  return out;
}

const place = (s, [l, h, w]) => ({ x: s.x + (s.ax ? l : w), y: s.y + h, z: s.z + (s.ax ? w : l) });
const middle = (s, spot) => { const p = place(s, spot); return { x: Math.floor(p.x) + 0.5, y: p.y, z: Math.floor(p.z) + 0.5 }; };

/** Median height and how uneven it is; undefined on wet ground. */
function level(dim, c, ax, [L, W]) {
  const ys = []; let wet = 0;
  for (let l = -L; l <= L; l += 6) for (let w = -W; w <= W; w += 5) {
    const g = groundAt(dim, c.x + (ax ? l : w), c.z + (ax ? w : l));
    if (g) ys.push(g.y); else wet++;
  }
  if (wet > (ys.length + wet) * 0.12) return undefined;
  ys.sort((a, b) => a - b);
  const at = (q) => ys[Math.floor((ys.length - 1) * q)];
  return { y: at(0.5), lean: at(0.92) - at(0.08) };
}

function* raise(dim, s, done) {
  const spec = SITES[s.kind], [L, W] = spec.reach, perms = new Map(), low = new Map();
  let n = 0;
  const perm = (id, states) => {
    const k = id + (states ? JSON.stringify(states) : "");
    if (!perms.has(k)) perms.set(k, BlockPermutation.resolve(id.includes(":") ? id : `minecraft:${id}`, id === "ladder" ? { facing_direction: s.ax ? 4 : 2 } : states));
    return perms.get(k);
  };
  for (let l = -L - 3; l <= L + 3; l++) for (let w = -W - 3; w <= W + 3; w++) for (let h = 1; h <= 26; h++) {
    const b = dim.getBlock(place(s, [l, h, w]));
    if (b && !b.isAir && LEAVES.test(b.typeId)) b.setType("minecraft:air");
    if (++n % 300 === 0) yield;
  }
  for (const [l, h, w, id, states] of spec.plan(rng(mapSeed(), s.x, s.z, 9))) {
    const at = place(s, [l, h, w]);
    dim.setBlockPermutation(at, perm(id, states));
    if (h <= 0 && id !== "air") { const k = `${l},${w}`; if (!(low.get(k)?.[1] <= h)) low.set(k, [l, h, w]); }
    if (++n % 80 === 0) yield;
  }
  // footings, from the lowest course down to solid ground
  for (const spot of low.values()) {
    const at = place(s, spot);
    for (let y = at.y - 1; y > at.y - 16; y--) {
      const b = dim.getBlock({ ...at, y });
      if (b && !b.isAir && !b.isLiquid) break;
      b?.setPermutation(perm("cobbled_deepslate"));
    }
    if (++n % 80 === 0) yield;
  }
  s.loot = spec.loot.map(() => 0);
  s.men = spec.guards.map(() => 0);
  tend(dim, s);
  done(s);
}

const surveyed = new Map(); // spot -> how uneven it was, so a second pass only looks where the first could not
const missed = new Map(); // post tag -> passes in a row without him
const TAG = "hollow_post:";
let folk; // set by folk.js, which knows who keeps shop when
export const onTown = (fn) => { folk = fn; };
/** Refills loot and posts. @returns true if anything changed */
export function tend(dim, s) {
  const spec = SITES[s.kind];
  let dirty = false;
  spec.loot.forEach((spot, i) => {
    let b; try { b = dim.getBlock(place(s, spot)); } catch { return; }
    if (!b) return;
    const id = `hollow:${spot[3]}`;
    if (s.loot[i] === -1) { if (b.typeId !== id) { s.loot[i] = now() + SITE.respawn[spot[3]]; dirty = true; } }
    else if (s.loot[i] <= now() && b.isAir) { b.setType(id); s.loot[i] = -1; dirty = true; }
  });
  const here = dim.getEntities({ families: ["hollow_guard"], location: { x: s.x, y: s.y + 10, z: s.z }, maxDistance: 80 });
  if (spec.safe) {
    const far = Math.hypot(...spec.reach) + SITE.purge;
    for (const e of dim.getEntities({ families: ["monster"], location: { x: s.x, y: s.y + 4, z: s.z }, maxDistance: far })) if (!e.nameTag) e.remove();
    folk?.(dim, s, spec, (spot) => middle(s, spot));
  }
  spec.guards.forEach((g, i) => {
    const tag = `${TAG}${s.x}:${s.z}:${i}`, home = middle(s, g), [man, ...spare] = here.filter((e) => e.hasTag(tag));
    for (const e of spare) e.remove(); // two of him: one was out of sight when his post was refilled
    if (man) {
      missed.delete(tag);
      // wandered off and nobody is fighting it: back to work
      const d = Math.hypot(man.location.x - home.x, man.location.z - home.z);
      if ((d > SITE.leash || Math.abs(man.location.y - home.y) > 12) && !dim.getPlayers({ location: man.location, maxDistance: 24 }).length) man.teleport(home);
      if (s.men[i] !== -1) { s.men[i] = -1; dirty = true; }
      return;
    }
    if (s.men[i] > now() || !dim.isChunkLoaded(home)) return;
    if (s.men[i] !== 0 && dim.getPlayers({ location: home, maxDistance: 20 }).length) return;
    // people load a moment after the ground does, so an empty post is believed only the third time
    if (s.men[i] === -1) {
      const n = (missed.get(tag) ?? 0) + 1;
      missed.set(tag, n);
      if (n < 3) return;
    }
    missed.delete(tag);
    try { dim.spawnEntity(`hollow:${g[3]}`, home).addTag(tag); } catch { return; }
    s.men[i] = -1; dirty = true;
  });
  if (spec.breaker) {
    const at = middle(s, spec.breaker);
    if (dim.isChunkLoaded(at) && !dim.getEntities({ type: "hollow:breaker", location: at, maxDistance: 4 }).length) try { dim.spawnEntity("hollow:breaker", at); } catch { /* next time */ }
  }
  return dirty;
}

world.afterEvents.entityDie.subscribe(guard("mandown", ({ deadEntity }) => {
  if (!/^hollow:(deckhand|gunner|bosun)$/.test(deadEntity.typeId)) return;
  const tag = deadEntity.getTags().find((x) => x.startsWith(TAG));
  if (!tag) return;
  const [x, z, i] = tag.slice(TAG.length).split(":").map(Number), [gx, gz] = gridOf({ x, z }), s = site(gx, gz);
  if (!s?.men || s.x !== x || s.z !== z) return;
  s.men[i] = now() + SITE.respawn.guard;
  put(gx, gz, s);
}));

/** The town whose peace covers this spot. */
export function townAt(at) {
  for (const s of known(at)) if (SITES[s.kind].safe && s.d < Math.hypot(...SITES[s.kind].reach) + 6 && Math.abs(at.y - s.y) < 40) return s;
  return undefined;
}
/** Inside the walls, cellar and roof included. */
export function inSite(at) {
  const s = siteNear(at, 24);
  if (!s) return undefined;
  const [L, W] = SITES[s.kind].reach, l = Math.abs(s.ax ? at.x - s.x : at.z - s.z), w = Math.abs(s.ax ? at.z - s.z : at.x - s.x);
  return l <= L + 1 && w <= W + 1 && at.y > s.y - 9 && at.y < s.y + 45 ? s : undefined;
}
const refuse = (ev, player) => { ev.cancel = true; system.run(() => { if (player.isValid) player.onScreenDisplay.setActionBar(t("hollow.err.site")); }); };
world.beforeEvents.playerBreakBlock.subscribe(guard("sitebreak", (ev) => {
  if (ev.block.typeId.startsWith("hollow:drum") || isCreative(ev.player) || ev.dimension.id !== "minecraft:overworld" || !inSite(ev.block.location)) return;
  refuse(ev, ev.player);
}));
world.beforeEvents.playerInteractWithBlock.subscribe(guard("siteplace", (ev) => {
  const id = ev.itemStack?.typeId;
  if (!id || isCreative(ev.player) || ev.player.dimension.id !== "minecraft:overworld" || /^hollow:(locker|strongbox|bench_\d)$/.test(ev.block.typeId)) return;
  if ((BlockTypes.get(id) || id.endsWith("_bucket")) && inSite(ev.block.location)) refuse(ev, ev.player);
}));

export async function settle(gx, gz) {
  const k = skey(gx, gz), dim = overworld(), areas = world.tickingAreaManager, kind = kindAt(gx, gz);
  if (busy.has(k)) return;
  busy.add(k);
  const [L, W] = SITES[kind].reach, R = L + 6;
  /** Loads the ground, looks at it, and builds if it will do. */
  const attempt = async (c, i, limit) => {
    const taken = () => { const w = nearestWreck(c); return (w && w.d < 75) || claimAt({ x: c.x, y: 64, z: c.z }, 60); };
    if (taken()) return {};
    const area = `${k}:${i}`, opts = { dimension: dim, from: { x: c.x - R, y: 0, z: c.z - R }, to: { x: c.x + R, y: 0, z: c.z + R } };
    for (let n = 0; !areas.hasCapacity(opts); n++) { if (n > 60) return { later: true }; await system.waitTicks(20); } // wrecks are using it
    try {
      if (!(await openArea(area, opts))) return { stalled: true };
      const ax = rng(c.x, c.z, 2)() < 0.5, g = level(dim, c, ax, [L, W]);
      if (!g) return {};
      if (g.lean > limit || taken() || !reserve(k, c.x, c.z, R)) return { lean: g.lean };
      await work(raise(dim, { kind, x: c.x, y: g.y, z: c.z, ax }, (s) => put(gx, gz, s)));
      return { built: true };
    } finally { closeArea(area); }
  };
  try {
    const seen = [];
    let stalled = false;
    for (const [i, c] of spots(gx, gz).entries()) {
      const spot = `${k}:${i}`;
      if (surveyed.has(spot)) { if (surveyed.get(spot) <= SITE.steep) seen.push([surveyed.get(spot), c]); continue; }
      const r = await attempt(c, i, SITE.slope);
      if (r.built || r.later) return;
      if (!r.stalled) surveyed.set(spot, r.lean ?? Infinity);
      stalled ||= !!r.stalled;
      if (r.lean <= SITE.steep) seen.push([r.lean, c]);
    }
    for (const [i, [, c]] of seen.sort((a, b) => a[0] - b[0]).entries()) {
      const r = await attempt(c, `s${i}`, SITE.steep);
      if (r.built || r.later) return;
      stalled ||= !!r.stalled;
    }
    if (stalled) return; // not a verdict on the ground: the next pass looks again
    put(gx, gz, { none: true });
  } finally { busy.delete(k); release(k); }
}

every(40, "sites", () => {
  const dim = overworld(), m = mapCentre(), half = mapHalf();
  for (const p of world.getPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    for (const [gx, gz] of around(p.location)) {
      if (!kindAt(gx, gz)) continue;
      const s = site(gx, gz);
      if (s?.none) continue;
      if (s) {
        if (Math.hypot(s.x - p.location.x, s.z - p.location.z) < SITE.tendAt && tend(dim, s)) put(gx, gz, s);
        continue;
      }
      const mx = m.x + gx * SITE.grid, mz = m.z + gz * SITE.grid, h = SITE.grid / 2;
      if (Math.abs(mx - m.x) + h * 0.8 > half || Math.abs(mz - m.z) + h * 0.8 > half) continue;
      // start once someone comes near the square, long before it could be seen
      const d = Math.max(Math.abs(p.location.x - mx), Math.abs(p.location.z - mz)) - h;
      if (d < SITE.buildAt) settle(gx, gz).catch((e) => console.error(`[hollowtide] site: ${e}\n${e?.stack}`));
    }
  }
});
