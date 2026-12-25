// Building with the rigging mallet. Everything snaps to a world-wide lattice: posts and walls sit on
// every 4th block, rooms are the 3x3 in between. Nothing about a base has to be remembered that way.
import { world, system, BlockPermutation } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { HULL } from "./config.js";
import { barred, besieged, claimAt, isCrew, sheltered } from "./claims.js";
import { LEAVES, SOFT, isNatural } from "./scatter.js";
import { nearest } from "./wreck.js";
import { count, every, give, guard, inventoryOf, isCreative, nameOf, t, take } from "./util.js";

export const PIECES = ["floor", "wall", "doorway", "port", "stairs"];
export const JOBS = ["upgrade", "repair", "demolish"];
const MALLET = "hollow:rigging_mallet";
const HULL_ID = /^hollow:hull_([1-4])$/;
const mode = new Map(); // player id -> piece or job

const mod4 = (n) => ((n % 4) + 4) % 4;
const cellOf = (n) => n - mod4(n);
export const tierOf = (b) => { const m = HULL_ID.exec(b?.typeId ?? ""); return m ? Number(m[1]) : b?.typeId === "hollow:hull_step" ? 1 : 0; };
const isHull = (b) => tierOf(b) > 0;
export const strainOf = (b) => b.permutation.getState("hollow:strain") ?? 0;
const get = (dim, x, y, z) => { try { return dim.getBlock({ x, y, z }); } catch { return undefined; } };
const SIDE = { North: [0, -1], South: [0, 1], West: [-1, 0], East: [1, 0] };
const DIRS = ["south", "west", "north", "east"];
const BACK = { south: "north", north: "south", east: "west", west: "east" }; // a step is climbed from its front
const VEC = { south: [0, 1], west: [-1, 0], north: [0, -1], east: [1, 0] };

export function facing(player) {
  const yaw = ((player.getRotation().y % 360) + 360) % 360;
  return DIRS[Math.round(yaw / 90) % 4];
}

/** Height a floor should take when the side of something is hit. */
function levelFromSide(dim, b, nx, nz) {
  // (nx, nz) points at the player; hull behind the hit block on the same level means it is a floor's edge
  const behind = (y) => isHull(get(dim, b.x - nx, y, b.z - nz));
  if (behind(b.y)) return b.y;
  for (let y = b.y + 1; y <= b.y + 4; y++) if (!isHull(get(dim, b.x, y, b.z)) || behind(y)) return y;
  return undefined;
}

/**
 * Works out what a click means. Pure: reads the world, changes nothing.
 * @returns {{ blocks: object[], clear: object[], error?: string }} step blocks carry `step: direction`
 */
export function plan(dim, piece, hit, face, dir) {
  const b = hit.location, blocks = [], clear = [], [fx, fz] = VEC[dir];
  const fail = (error) => ({ blocks, clear, error });
  const side = SIDE[face];

  if (piece === "floor") {
    if (face === "Down") return fail("hollow.err.aim");
    let y, x0, z0;
    if (side) {
      if (!isHull(hit)) return fail("hollow.err.aim");
      y = levelFromSide(dim, b, side[0], side[1]);
      x0 = cellOf(b.x + side[0]); z0 = cellOf(b.z + side[1]);
      if (side[0] < 0 && mod4(b.x) === 0) x0 = b.x - 4;
      if (side[1] < 0 && mod4(b.z) === 0) z0 = b.z - 4;
    } else {
      if (isHull(hit)) return fail("hollow.err.aim");
      y = b.y + 1; x0 = cellOf(b.x); z0 = cellOf(b.z);
    }
    if (y === undefined) return fail("hollow.err.aim");
    // leave the stairwell open
    const open = new Set();
    for (let x = 1; x <= 3; x++) for (let z = 1; z <= 3; z++) for (let d = 1; d <= 3; d++) {
      if (get(dim, x0 + x, y - d, z0 + z)?.typeId === "hollow:hull_step") open.add(`${x},${z}`);
    }
    for (let x = 0; x <= 4; x++) for (let z = 0; z <= 4; z++) if (!open.has(`${x},${z}`)) blocks.push({ x: x0 + x, y, z: z0 + z });
    // stands on at least two corners, on posts if need be
    let feet = 0;
    for (const [x, z] of [[0, 0], [4, 0], [0, 4], [4, 4]]) {
      for (let d = 1; d <= HULL.piling + 1; d++) {
        const under = get(dim, x0 + x, y - d, z0 + z);
        if (!under) break;
        if (SOFT.test(under.typeId) || under.isLiquid) continue;
        if (!isHull(under) && !isNatural(under)) break;
        feet++;
        for (let k = 1; k < d; k++) blocks.push({ x: x0 + x, y: y - k, z: z0 + z });
        break;
      }
    }
    if (feet < 2) return fail("hollow.err.support");
  } else {
    if (face !== "Up" || !isHull(hit)) return fail("hollow.err.onfloor");
    const y = b.y + 1;
    if (piece === "stairs") {
      if (mod4(b.x) === 0 || mod4(b.z) === 0) return fail("hollow.err.inside");
      for (let i = 1; i <= 4; i++) { // the fourth step is let into the edge of the floor above
        const along = (v, f) => (f > 0 ? cellOf(v) + i : cellOf(v) + 4 - i);
        const x = fx ? along(b.x, fx) : b.x, z = fz ? along(b.z, fz) : b.z;
        for (let k = 0; i < 4 && k < i - 1; k++) blocks.push({ x, y: y + k, z });
        blocks.push({ x, y: y + i - 1, z, step: dir });
        if (i < 4) clear.push({ x, y: y + 3, z });
      }
    } else {
      const line = (v, f) => (mod4(v) === 0 ? v : cellOf(v) + (f > 0 ? 4 : 0));
      for (let i = 0; i <= 4; i++) for (let h = 0; h < 3; h++) {
        if (piece === "doorway" && i === 2 && h < 2) continue;
        if (piece === "port" && i === 2 && h === 1) continue;
        blocks.push(fx ? { x: line(b.x, fx), y: y + h, z: cellOf(b.z) + i } : { x: cellOf(b.x) + i, y: y + h, z: line(b.z, fz) });
      }
    }
  }

  const need = [];
  for (const p of blocks) {
    const at = get(dim, p.x, p.y, p.z);
    if (!at) return fail("hollow.err.unloaded");
    if (isHull(at) && !(p.step && HULL_ID.test(at.typeId))) continue;
    if (!isHull(at) && !SOFT.test(at.typeId) && !at.isLiquid && !isNatural(at) && !LEAVES.test(at.typeId)) return { ...fail("hollow.err.blocked"), blocks: need };
    need.push(p);
  }
  if (!need.length) return fail("hollow.err.already");
  return { blocks: need, clear };
}

const price = (tier, n, part = 1) => Object.fromEntries(Object.entries(HULL.cost[tier - 1]).map(([id, c]) => [id, Math.max(1, Math.ceil(c * n * part))]));
const affords = (player, cost) => isCreative(player) || Object.entries(cost).every(([id, n]) => count(inventoryOf(player), id) >= n);
const charge = (player, cost) => { if (!isCreative(player)) for (const [id, n] of Object.entries(cost)) take(inventoryOf(player), id, n); };

function standing(dim, blocks) {
  const taken = new Set(blocks.map((p) => `${p.x},${p.y},${p.z}`));
  return dim.getPlayers().some((p) => {
    const { x, y, z } = p.location;
    for (const dx of [-0.29, 0.29]) for (const dz of [-0.29, 0.29]) for (const dy of [0.01, 1, 1.7]) if (taken.has(`${Math.floor(x + dx)},${Math.floor(y + dy)},${Math.floor(z + dz)}`)) return true;
    return false;
  });
}

/** @returns error key */
export function build(player, piece, hit, face) {
  const dim = player.dimension;
  if (dim.id !== "minecraft:overworld") return "hollow.err.overworld";
  const p = plan(dim, piece, hit, face, facing(player));
  if (p.error) return p.error;
  if (p.blocks.some((b) => barred(player, b))) return "hollow.claim.barred";
  const w = nearest(hit.location);
  if (w && w.d < HULL.wreckGap) return "hollow.err.wreck";
  if (standing(dim, p.blocks)) return "hollow.err.standing";
  const cost = price(1, p.blocks.length);
  if (!affords(player, cost)) return "hollow.err.short";
  charge(player, cost);
  for (const b of p.blocks) {
    dim.setBlockPermutation(b, b.step
      ? BlockPermutation.resolve("hollow:hull_step", { "minecraft:cardinal_direction": BACK[b.step] })
      : BlockPermutation.resolve("hollow:hull_1"));
  }
  for (const c of p.clear) if (HULL_ID.test(get(dim, c.x, c.y, c.z)?.typeId ?? "")) dim.setBlockType(c, "minecraft:air");
  dim.playSound("dig.wood", hit.location, { pitch: 0.7 });
  return undefined;
}

/** The slab of hull a mallet blow works on: one cell of floor, or one cell of wall. */
export function region(hit, face) {
  const { x, y, z } = hit.location, dim = hit.dimension, out = [], tier = tierOf(hit), side = SIDE[face];
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const at = !side ? [cellOf(x) + i, y, cellOf(z) + j] : side[0] ? [x, y + j - 2, cellOf(z) + i] : [cellOf(x) + i, y + j - 2, z];
    const b = get(dim, ...at);
    if (b && b.typeId === hit.typeId && tierOf(b) === tier) out.push(b);
  }
  return out;
}

/** @returns error key */
export function rework(player, job, hit, face) {
  const tier = tierOf(hit), dim = player.dimension;
  if (!tier) return "hollow.err.nothull";
  if (barred(player, hit.location)) return "hollow.claim.barred";
  if (job !== "demolish" && besieged(claimAt(hit.location))) return "hollow.err.siege";
  let blocks = region(hit, face);
  if (job === "upgrade") {
    if (tier === 4 || hit.typeId === "hollow:hull_step") return "hollow.err.top";
    // as much of the panel as the bag can pay for
    while (blocks.length && !affords(player, price(tier + 1, blocks.length))) blocks.pop();
    if (!blocks.length) return "hollow.err.short";
    charge(player, price(tier + 1, blocks.length));
    for (const b of blocks) b.setType(`hollow:hull_${tier + 1}`);
    dim.playSound(tier > 1 ? "random.anvil_use" : "dig.stone", hit.location, { pitch: 1.2, volume: 0.6 });
  } else if (job === "repair") {
    blocks = blocks.filter((b) => strainOf(b) > 0);
    if (!blocks.length) return "hollow.err.sound";
    const worn = blocks.reduce((s, b) => s + strainOf(b), 0);
    const cost = price(tier, worn, 0.2);
    if (!affords(player, cost)) return "hollow.err.short";
    charge(player, cost);
    for (const b of blocks) b.setPermutation(b.permutation.withState("hollow:strain", 0));
    dim.playSound("dig.wood", hit.location, { pitch: 1.3 });
  } else {
    const c = claimAt(hit.location);
    if (!isCreative(player) && !(c && isCrew(c, player))) return "hollow.err.notcrew";
    for (const b of blocks) b.setType("minecraft:air");
    if (!isCreative(player)) for (const [id, n] of Object.entries(HULL.cost[tier - 1])) {
      const back = Math.floor((n * blocks.length) / 2);
      if (back) give(player, id, back);
    }
    dim.playSound("dig.wood", hit.location, { pitch: 0.5 });
  }
  return undefined;
}

/** One step closer to falling apart. @returns true when it gave way */
export function strain(block, by = 1) {
  if (!isHull(block)) return false;
  const s = strainOf(block) + by;
  if (s <= 3) { block.setPermutation(block.permutation.withState("hollow:strain", s)); return false; }
  const { dimension } = block, at = block.center(), wood = tierOf(block) === 1;
  block.setType("minecraft:air");
  dimension.playSound(wood ? "dig.wood" : "dig.stone", at, { pitch: 0.6 });
  return true;
}

async function choose(player) {
  const opts = [...PIECES, ...JOBS];
  const form = new ActionFormData().title(nameOf(MALLET)).body(t("hollow.build.help"));
  for (const o of opts) form.button({ rawtext: [t(`hollow.build.${o}`), { text: "\n§8" }, t(`hollow.build.${o}_d`)] }, `textures/ui/hollow/build_${o}`);
  const res = await form.show(player);
  if (!res.canceled && player.isValid) mode.set(player.id, opts[res.selection]);
}

const last = new Map();
export function swing(player, hit, face) {
  // a click on a block arrives as two events
  if (system.currentTick - (last.get(player.id) ?? -99) < 5) return;
  last.set(player.id, system.currentTick);
  if (player.isSneaking || !mode.has(player.id)) { choose(player).catch((e) => console.error(`[hollowtide] mallet: ${e}`)); return; }
  if (!hit) return;
  const m = mode.get(player.id);
  const err = PIECES.includes(m) ? build(player, m, hit, face) : rework(player, m, hit, face);
  if (!err) return;
  player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§c" }, t(err)] });
  player.playSound("note.bass", { pitch: 0.7, volume: 0.5 });
}
export const setMode = (player, m) => mode.set(player.id, m);

export const itemComponents = {
  "hollow:mallet": {
    onUse: guard("mallet", ({ source }) => { const h = source.getBlockFromViewDirection({ maxDistance: 7 }); swing(source, h?.block, h?.face); }),
    onUseOn: guard("mallet", ({ source, block, blockFace }) => swing(source, block, blockFace)),
  },
};
export const blockComponents = {
  "hollow:hull": {
    // unpaid or unclaimed hulls rot, a little at a time, only while someone is around to see it
    onRandomTick: guard("rot", ({ block }) => {
      const tier = tierOf(block);
      if (tier && Math.random() < HULL.rot[tier - 1] && !sheltered(block.location)) strain(block);
    }),
  },
};

/** Outline of what the next click will do, seen only by the one holding the mallet. */
function ghost(player) {
  const m = mode.get(player.id), h = player.getBlockFromViewDirection({ maxDistance: 7 });
  if (!m) { player.onScreenDisplay.setActionBar(t("hollow.build.pick")); return; }
  const label = (cost, bad) => {
    const parts = [{ text: "§6" }, t(`hollow.build.${m}`)];
    for (const [id, n] of Object.entries(cost)) parts.push({ text: `  ${bad ? "§c" : "§f"}${n} ` }, nameOf(id));
    player.onScreenDisplay.setActionBar({ rawtext: parts });
  };
  if (!h) { label({}); return; }
  let spots, ok, cost = {};
  if (PIECES.includes(m)) {
    const p = plan(player.dimension, m, h.block, h.face, facing(player));
    spots = p.blocks;
    ok = !p.error;
    if (ok) { cost = price(1, spots.length); ok = affords(player, cost) && !barred(player, spots[0]); }
  } else {
    const tier = tierOf(h.block);
    spots = tier ? region(h.block, h.face).map((b) => b.location) : [];
    if (m === "upgrade" && tier && tier < 4) cost = price(tier + 1, spots.length);
    ok = affords(player, cost);
  }
  label(cost, !ok);
  if (!spots.length) return;
  const lo = { ...spots[0] }, hi = { ...spots[0] };
  for (const s of spots) for (const a of ["x", "y", "z"]) { lo[a] = Math.min(lo[a], s[a]); hi[a] = Math.max(hi[a], s[a]); }
  const dot = (x, y, z) => { try { player.spawnParticle(ok ? "hollow:plan" : "hollow:plan_bad", { x, y, z }); } catch { /* unloaded */ } };
  const A = [lo.x, lo.y, lo.z], B = [hi.x + 1, hi.y + 1, hi.z + 1];
  for (let axis = 0; axis < 3; axis++) for (const u of [0, 1]) for (const v of [0, 1]) for (let s = A[axis]; s <= B[axis]; s += 0.5) {
    const at = [0, 0, 0], [p, q] = [(axis + 1) % 3, (axis + 2) % 3];
    at[axis] = s; at[p] = u ? B[p] : A[p]; at[q] = v ? B[q] : A[q];
    dot(...at);
  }
}
every(6, "ghost", () => {
  for (const p of world.getPlayers()) if (inventoryOf(p)?.getItem(p.selectedSlotIndex)?.typeId === MALLET) ghost(p);
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => { mode.delete(playerId); last.delete(playerId); });

// Hull is chipped, never mined whole. Behind a paid claim not even that.
world.beforeEvents.playerBreakBlock.subscribe(guard("hullbreak", (ev) => {
  const { player, block } = ev;
  if (ev.cancel || isCreative(player) || !isHull(block)) return;
  ev.cancel = true;
  const { dimension, location } = block;
  system.run(guard("strain", () => { const b = dimension.getBlock(location); if (b) strain(b); }));
}));
