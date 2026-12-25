// Stranded hulls. Each one is grown from a seed, so no two are broken in the same places.
import { world, system, BlockPermutation } from "@minecraft/server";
import { WRECK } from "./config.js";
import { every, guard, load, mapSeed, now, overworld, rng, save } from "./util.js";
import { mapCentre, mapHalf } from "./edge.js";
import { claimAt } from "./claims.js";
import { groundAt, LEAVES } from "./scatter.js";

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

/** Yields [l, h, w, block] in ship space: l bow to stern, h up, w to port. */
export function* hullPlan(r) {
  const patch = Array.from({ length: 60 }, () => r());
  const skin = (l, h, s) => {
    const n = patch[(((l + 20) >> 2) * 5 + (h >> 1) * 3 + (s > 0 ? 17 : 0)) % 60] * 0.7 + r() * 0.3;
    if (n < 0.13 && h > 1) return undefined;
    if (n < 0.36) return "waxed_weathered_copper";
    if (n < 0.58) return "waxed_oxidized_copper";
    if (n < 0.68) return "waxed_exposed_copper";
    return n < 0.84 ? "brown_terracotta" : "polished_deepslate";
  };
  const half = (l, h) => {
    const taper = l < 0 ? 1 - (-l / 17) ** 2.2 : 1 - (l / 19) ** 5;
    return Math.round(5.4 * Math.max(0, taper) * Math.min(1, 0.55 + h * 0.16));
  };
  const top = (l) => (l < -11 ? 8 : l < -8 ? 7 : 6);
  // clear, floor and skin
  for (let l = -HULL; l <= HULL; l++) {
    for (let h = 0; h <= top(l) + 6; h++) {
      const b = half(l, Math.min(h, 6));
      for (let w = -b; w <= b; w++) {
        const shell = h <= top(l) && (Math.abs(w) === b || Math.abs(w) > half(l, h - 1) || l === HULL);
        if (h === 0) yield [l, h, w, r() < 0.25 ? "gravel" : r() < 0.4 ? "polished_deepslate" : "spruce_planks"];
        else if (!shell) yield [l, h, w, "air"];
        else if (l % 5 === 0) yield [l, h, w, "dark_oak_wood"];
        else yield [l, h, w, skin(l, h, w) ?? "air"];
      }
    }
  }
  // the gash you walk in through, and one opposite
  const gash = r() < 0.5 ? 1 : -1;
  for (const [at, side] of [[1, gash], [7, -gash]]) for (let l = at; l < at + 3; l++) for (let h = 1; h <= 3; h++) for (let w = 3; w <= 6; w++) {
    if (h < 3 || l !== at) yield [l, h, w * side, "air"];
  }
  // what is left of the deck
  for (let l = -12; l <= 14; l++) for (let w = -half(l, 6) + 1; w < half(l, 6); w++) {
    const hold = l > -3 && l < 5 && Math.abs(w) < 3;
    if (!hold && r() > 0.16) yield [l, 5, w, r() < 0.8 ? "spruce_planks" : "dark_oak_planks"];
  }
  // ladder well up to the deck
  for (let h = 1; h <= 5; h++) yield [9, h, 0, "dark_oak_wood"];
  for (let h = 1; h <= 5; h++) yield [8, h, 0, "ladder"];
  // wheelhouse
  for (let l = 9; l <= 14; l++) for (let w = -3; w <= 3; w++) for (let h = 6; h <= 9; h++) {
    const wall = l === 9 || l === 14 || Math.abs(w) === 3;
    if (h === 9) { if (r() > 0.2) yield [l, h, w, "waxed_weathered_cut_copper"]; }
    else if (!wall || (l === 9 && Math.abs(w) < 2 && h < 8)) yield [l, h, w, "air"];
    else if (h === 7 && (l + w) % 2 === 0) yield [l, h, w, r() < 0.5 ? "iron_bars" : "air"];
    else yield [l, h, w, r() < 0.7 ? "waxed_exposed_cut_copper" : "waxed_weathered_cut_copper"];
  }
  // snapped mast, lying off the port side
  for (let h = 6; h <= 10; h++) yield [-6, h, 0, "dark_oak_log"];
  for (let i = 0; i < 7; i++) yield [-6 + (i >> 2), 1, gash * (7 + i), "dark_oak_wood"];
  for (let i = 0; i < 9; i++) yield [Math.floor(r() * 28) - 14, 1, (r() < 0.5 ? -1 : 1) * (7 + Math.floor(r() * 3)), r() < 0.5 ? "waxed_weathered_copper" : "cobbled_deepslate"];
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

async function settle(gx, gz) {
  const k = skey(gx, gz), dim = overworld(), areas = world.tickingAreaManager;
  if (busy.has(k)) return;
  busy.add(k);
  const finish = (s) => { sites.set(k, s); save(world, k, s); };
  try {
    for (const [i, c] of candidates(gx, gz).entries()) {
      const area = `${k}:${i}`;
      const opts = { dimension: dim, from: { x: c.x - 20, y: 0, z: c.z - 20 }, to: { x: c.x + 20, y: 0, z: c.z + 20 } };
      if (!areas.hasCapacity(opts)) return;
      if (areas.hasTickingArea(area)) areas.removeTickingArea(area); // left over from a crash
      await areas.createTickingArea(area, opts);
      try {
        if (claimAt({ x: c.x, y: 64, z: c.z }, 60)) continue;
        const ax = rng(c.x, c.z)() < 0.5;
        const y = survey(dim, c, ax);
        if (y === undefined) continue;
        await new Promise((resolve) => system.runJob(raise(dim, { x: c.x, y, z: c.z, ax }, (s) => { finish(s); resolve(); })));
        return;
      } finally { areas.removeTickingArea(area); }
    }
    finish({ none: true }); // open water or cliffs: this square stays empty
  } finally { busy.delete(k); }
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
