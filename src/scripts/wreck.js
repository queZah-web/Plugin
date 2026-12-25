// Stranded hulls. Each one is grown from a seed, so no two are broken in the same places.
import { world, system, BlockPermutation } from "@minecraft/server";
import { WRECK } from "./config.js";
import { every, guard, load, mapSeed, now, overworld, rng, save, release, reserve, work, openArea, closeArea } from "./util.js";
import { mapCentre, mapHalf } from "./edge.js";
import { claimAt } from "./claims.js";
import { groundAt, LEAVES } from "./scatter.js";
import { hullPlan } from "./plans.js";
import { siteNear } from "./sites.js";

const HULL = 16; // half length
const skey = (gx, gz) => `hollow:w:${gx}:${gz}`;
const sites = new Map();
const busy = new Set();

/** Candidate spots inside one grid square, best first. */
export function candidates(gx, gz) {
  const r = rng(mapSeed(), gx, gz, 91), mid = mapCentre(), out = [];
  for (let i = 0; i < 12; i++) {
    if (gx === 0 && gz === 0) {
      const a = (r() + i / 5) * Math.PI * 2, far = WRECK.first + Math.floor(i / 3) * 22;
      out.push({ x: Math.floor(mid.x + Math.cos(a) * far), z: Math.floor(mid.z + Math.sin(a) * far) });
    } else {
      out.push({ x: Math.floor(mid.x + (gx - 0.5 + 0.2 + r() * 0.6) * WRECK.grid), z: Math.floor(mid.z + (gz - 0.5 + 0.2 + r() * 0.6) * WRECK.grid) });
    }
  }
  return out;
}

function survey(dim, c, alongX) {
  const ys = [];
  for (let l = -HULL; l <= HULL; l += 4) for (const w of [-5, 0, 5]) {
    const g = groundAt(dim, c.x + (alongX ? l : w), c.z + (alongX ? w : l));
    if (!g) return undefined;
    ys.push(g.y);
  }
  ys.sort((a, b) => a - b);
  return ys[ys.length - 1] - ys[0] <= 7 ? ys[Math.floor(ys.length / 2)] : undefined;
}

/** Loot spots in ship space. */
const LOOT_SPOTS = [
  [12, 6, 1, "locker"], [-9, 1, 1, "locker"], [-7, 1, -2, "drum"], [-6, 1, 2, "drum_tar"],
  [5, 1, 2, "drum"], [6, 1, 2, "drum"], [11, 1, -2, "drum_tar"], [-10, 6, -1, "drum"],
];
const BREAKER_SPOT = [-1, 1, 0];

const place = (s, [l, h, w]) => ({ x: s.x + (s.ax ? l : w), y: s.y + h, z: s.z + (s.ax ? w : l) });

function* raise(dim, s, done) {
  const r = rng(mapSeed(), s.x, s.z, 5);
  let n = 0;
  const cache = {};
  const perm = (id) => (cache[id] ??= BlockPermutation.resolve(`minecraft:${id}`));
  // fell what grew where she lies
  for (let l = -HULL - 4; l <= HULL + 4; l++) for (let w = -10; w <= 10; w++) for (let h = 1; h <= 26; h++) {
    const b = dim.getBlock(place(s, [l, h, w]));
    if (b && !b.isAir && (LEAVES.test(b.typeId) || b.typeId === "minecraft:vine")) b.setType("minecraft:air");
    if (++n % 250 === 0) yield;
  }
  for (const [l, h, w, id] of hullPlan(r)) {
    const at = place(s, [l, h, w]);
    let p = perm(id);
    if (id === "ladder") p = p.withState("facing_direction", s.ax ? 4 : 2);
    dim.setBlockPermutation(at, p);
    if (h === 0) { // no floating hulls on a slope
      for (let y = at.y - 1; y > at.y - 7; y--) {
        const b = dim.getBlock({ ...at, y });
        if (b && !b.isAir && !b.isLiquid) break;
        b?.setPermutation(perm("cobbled_deepslate"));
      }
    }
    if (++n % 60 === 0) yield;
  }
  s.loot = LOOT_SPOTS.map(() => 0);
  restock(dim, s);
  done(s);
}

/** Returns true if anything changed. */
export function restock(dim, s) {
  let dirty = false;
  LOOT_SPOTS.forEach((spot, i) => {
    const at = place(s, spot), b = dim.getBlock(at);
    if (!b) return;
    const id = `hollow:${spot[3]}`;
    if (s.loot[i] === -1) {
      if (b.typeId !== id) { s.loot[i] = now() + (spot[3] === "locker" ? WRECK.lockerRespawn : WRECK.drumRespawn); dirty = true; }
    } else if (s.loot[i] <= now() && b.isAir) { b.setType(id); s.loot[i] = -1; dirty = true; }
  });
  const c = place(s, BREAKER_SPOT), at = { x: c.x + 0.5, y: c.y, z: c.z + 0.5 };
  if (dim.isChunkLoaded(at) && !dim.getEntities({ type: "hollow:breaker", location: at, maxDistance: 4 }).length) {
    dim.spawnEntity("hollow:breaker", at, { initialRotation: s.ax ? 90 : 0 });
  }
  return dirty;
}

export function site(gx, gz) {
  const k = skey(gx, gz);
  if (!sites.has(k)) sites.set(k, load(world, k, undefined));
  return sites.get(k);
}

export async function settle(gx, gz) {
  const k = skey(gx, gz), dim = overworld(), areas = world.tickingAreaManager;
  if (busy.has(k) || busy.size >= 3) return; // leave room for the landmarks
  busy.add(k);
  const finish = (s) => { sites.set(k, s); save(world, k, s); };
  try {
    let stalled = false;
    for (const [i, c] of candidates(gx, gz).entries()) {
      const area = `${k}:${i}`;
      const opts = { dimension: dim, from: { x: c.x - 20, y: 0, z: c.z - 20 }, to: { x: c.x + 20, y: 0, z: c.z + 20 } };
      if (!areas.hasCapacity(opts)) return;
      try {
        if (!(await openArea(area, opts))) { stalled = true; continue; }
        if (claimAt({ x: c.x, y: 64, z: c.z }, 60)) continue;
        if (siteNear(c, 60)) continue;
        const ax = rng(c.x, c.z)() < 0.5;
        const y = survey(dim, c, ax);
        if (y === undefined || siteNear(c, 60) || !reserve(k, c.x, c.z, 24)) continue;
        await work(raise(dim, { x: c.x, y, z: c.z, ax }, finish));
        return;
      } finally { closeArea(area); }
    }
    if (!stalled) finish({ none: true }); // open water or cliffs: this square stays empty
  } finally { busy.delete(k); release(k); }
}

const gridOf = (at) => {
  const m = mapCentre();
  return [Math.floor((at.x - m.x) / WRECK.grid + 0.5), Math.floor((at.z - m.z) / WRECK.grid + 0.5)];
};

export function nearest(at) {
  const [gx, gz] = gridOf(at);
  let best;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const s = site(gx + a, gz + b);
    if (!s || s.none) continue;
    const d = Math.hypot(s.x - at.x, s.z - at.z);
    if (!best || d < best.d) best = { ...s, d };
  }
  return best;
}

every(40, "wrecks", () => {
  const dim = overworld(), mid = mapCentre(), half = mapHalf();
  const seen = new Set();
  for (const p of world.getPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    const [px, pz] = gridOf(p.location);
    for (let gx = px - 1; gx <= px + 1; gx++) for (let gz = pz - 1; gz <= pz + 1; gz++) {
      const k = skey(gx, gz);
      if (seen.has(k)) continue;
      const s = site(gx, gz);
      if (s?.none) continue;
      const c = s ?? candidates(gx, gz)[0];
      if (Math.abs(c.x - mid.x) > half - 40 || Math.abs(c.z - mid.z) > half - 40) continue;
      const d = Math.hypot(c.x - p.location.x, c.z - p.location.z);
      if (!s) { if (d < WRECK.buildAt) { seen.add(k); settle(gx, gz).catch(guard("settle", (e) => { throw e; })); } continue; }
      if (d < 44) { seen.add(k); if (d > 24 && restock(dim, s)) save(world, k, s); }
    }
  }
});
