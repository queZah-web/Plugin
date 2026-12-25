// Nodes and drums live in fixed, seeded slots. A slot refills where it was emptied.
import { world, LocationInUnloadedChunkError } from "@minecraft/server";
import { SCATTER } from "./config.js";
import { sheltered } from "./claims.js";
import { siteNear } from "./sites.js";
import { every, load, mapSeed, now, overworld, rng, save } from "./util.js";
import { mapCentre, mapHalf } from "./edge.js";

const NATURAL = new Set(["grass_block", "dirt", "coarse_dirt", "podzol", "sand", "red_sand", "gravel", "stone", "granite", "diorite", "andesite",
  "snow", "snow_block", "mycelium", "moss_block", "pale_moss_block", "mud", "clay", "sandstone", "red_sandstone", "terracotta", "calcite", "tuff",
  "deepslate", "rooted_dirt", "packed_mud", "orange_terracotta", "yellow_terracotta", "brown_terracotta", "red_terracotta", "white_terracotta", "light_gray_terracotta"].map((n) => `minecraft:${n}`));
for (const n of ["salt_crust", "silt"]) NATURAL.add(`hollow:${n}`);
export const SOFT = /^minecraft:(air|snow_layer|short_grass|tall_grass|fern|large_fern|deadbush|bush|firefly_bush|leaf_litter|wildflowers|pink_petals|short_dry_grass|tall_dry_grass|dandelion|poppy|cornflower|allium|azure_bluet|oxeye_daisy|lily_of_the_valley|blue_orchid|\w+_tulip|sunflower|lilac|rose_bush|peony|\w+_mushroom|vine)$/;
export const LEAVES = /leaves|kelp_stalk|bone_block|coral|_log$|mushroom_block|mushroom_stem|bee_nest|cocoa|mangrove_roots|_stem$/;
const NODE_ODDS = [["node_timber", 0.32], ["node_shale", 0.62], ["node_bloom", 0.84], ["node_brine", 1]];

export const isNatural = (block) => NATURAL.has(block.typeId);

/** Real ground under trees and plants; undefined when not loaded, null when unusable. */
export function groundAt(dim, x, z) {
  let b;
  try { b = dim.getTopmostBlock({ x, z }); } catch { return undefined; }
  if (!b) return undefined;
  for (let i = 0; b && i < 40; i++, b = b.below()) {
    if (SOFT.test(b.typeId) || LEAVES.test(b.typeId)) continue;
    // getTopmostBlock looks straight through water
    return isNatural(b) && !b.above()?.isLiquid ? b : null;
  }
  return null;
}

const cells = new Map(); // "cx:cz" -> { slots, state, seen }
const key = (cx, cz) => `hollow:c:${cx}:${cz}`;

function layout(cx, cz) {
  const r = rng(mapSeed(), cx, cz, 7), S = SCATTER.cell, slots = [];
  if (r() < SCATTER.driftChance) {
    const x = 8 + r() * 16, z = 8 + r() * 16, a = r() * Math.PI;
    for (let i = -1; i <= 1; i++) {
      slots.push({ x: Math.floor(cx * S + x + Math.cos(a) * i * 3), z: Math.floor(cz * S + z + Math.sin(a) * i * 3 + r() * 2), type: r() < 0.3 ? "drum_tar" : "drum" });
    }
    return slots;
  }
  for (let i = 0; i < 4; i++) {
    const roll = r();
    slots.push({ x: Math.floor(cx * S + 2 + r() * (S - 4)), z: Math.floor(cz * S + 2 + r() * (S - 4)), type: NODE_ODDS.find((o) => roll < o[1])[0] });
  }
  return slots;
}

/** state per slot: 0 = due now, [y] = standing at y, n = empty until unix time n */
export function cell(cx, cz) {
  const k = key(cx, cz);
  let c = cells.get(k);
  if (!c) {
    if (cells.size > 3000) cells.clear();
    const slots = layout(cx, cz);
    c = { slots, state: load(world, k, slots.map(() => 0)), seen: slots.map(() => false) };
    cells.set(k, c);
  }
  return c;
}

const wait = (type) => now() + (type.startsWith("drum") ? SCATTER.drumRespawn : SCATTER.nodeRespawn);

/** Called by the blocks themselves, whatever destroyed them. */
export function emptied({ x, y, z }) {
  const cx = Math.floor(x / SCATTER.cell), cz = Math.floor(z / SCATTER.cell);
  for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = cell(cx + a, cz + b);
    const i = c.slots.findIndex((s, n) => s.x === x && s.z === z && Array.isArray(c.state[n]) && c.state[n][0] === y);
    if (i < 0) continue;
    c.state[i] = wait(c.slots[i].type);
    save(world, key(cx + a, cz + b), c.state);
    return true;
  }
  return false;
}

export function fillAround(dim, at) {
  const S = SCATTER.cell, R = SCATTER.reach, mid = mapCentre(), half = mapHalf();
  let placed = 0;
  for (let cx = Math.floor((at.x - R) / S); cx <= Math.floor((at.x + R) / S); cx++) {
    for (let cz = Math.floor((at.z - R) / S); cz <= Math.floor((at.z + R) / S); cz++) {
      const c = cell(cx, cz);
      let dirty = false;
      const visit = (s, i) => {
        const st = c.state[i], d = Math.hypot(s.x - at.x, s.z - at.z);
        if (d > R || Math.abs(s.x - mid.x) > half - 8 || Math.abs(s.z - mid.z) > half - 8) return;
        if (Array.isArray(st)) {
          if (c.seen[i] || !dim.isChunkLoaded({ x: s.x, y: st[0], z: s.z })) return;
          c.seen[i] = true; // once per session: was it moved by a piston, a command, a crash?
          if (dim.getBlock({ x: s.x, y: st[0], z: s.z })?.typeId !== `hollow:${s.type}`) { c.state[i] = wait(s.type); dirty = true; }
          return;
        }
        if (d < SCATTER.clear || st > now()) return;
        const ground = groundAt(dim, s.x, s.z);
        if (ground === undefined) return;
        const spot = ground?.above();
        if (!spot || !SOFT.test(spot.typeId)) { c.state[i] = wait(s.type); dirty = true; return; }
        if (sheltered(spot.location) || siteNear(spot.location, 8)) { c.state[i] = wait(s.type); dirty = true; return; } // not in someone's living room
        const over = spot.above();
        if (over && over.typeId !== "minecraft:air" && SOFT.test(over.typeId)) over.setType("minecraft:air");
        spot.setType(`hollow:${s.type}`);
        c.state[i] = [spot.y]; c.seen[i] = true; dirty = true; placed++;
      };
      c.slots.forEach((s, i) => {
        // a chunk can be loaded but not ticking yet; the slot simply waits for the next pass
        try { visit(s, i); } catch (e) { if (!(e instanceof LocationInUnloadedChunkError)) throw e; }
      });
      if (dirty) save(world, key(cx, cz), c.state);
    }
  }
  return placed;
}

every(30, "scatter", () => {
  for (const p of world.getPlayers()) if (p.dimension.id === "minecraft:overworld") fillAround(overworld(), p.location);
});
