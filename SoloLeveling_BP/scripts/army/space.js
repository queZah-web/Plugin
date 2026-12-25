// Finding room: where a shadow can stand, and tunnels through natural rock.
import { isProtected } from "../state.js";
import { BUILT, NATURAL, PASS } from "./jobs.js";

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const get = (dim, x, y, z) => {
  try {
    return dim.getBlock({ x, y, z });
  } catch {
    return undefined; // unloaded, or above/below the world
  }
};
export const passable = (b) => !!b && !b.isLiquid && (b.isAir || PASS.test(b.typeId));
const solid = (b) => !!b && !b.isLiquid && !passable(b);

/** Feet at x,y,z: two free blocks on solid ground. */
export const canStand = (dim, x, y, z) => solid(get(dim, x, y - 1, z)) && passable(get(dim, x, y, z)) && passable(get(dim, x, y + 1, z));

/** Closest place to stand next to a block, or undefined. */
export function standNear(dim, t, from) {
  let best, bd = Infinity;
  for (const [dx, dz] of [...SIDES, [1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) {
    for (const dy of dx || dz ? [0, -1, 1, -2] : [1, -3]) {
      const p = { x: t.x + dx, y: t.y + dy, z: t.z + dz };
      const d = (p.x - from.x) ** 2 + (p.y - from.y) ** 2 * 2 + (p.z - from.z) ** 2;
      if (d < bd && canStand(dim, p.x, p.y, p.z)) {
        best = p;
        bd = d;
      }
    }
  }
  return best;
}

/** A free place near a location (falls back to the location itself). */
export function roomNear(dim, l, spread = 2.5) {
  const y0 = Math.floor(l.y + 0.01);
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * Math.PI * 2;
    const x = l.x + Math.cos(a) * spread;
    const z = l.z + Math.sin(a) * spread;
    for (const dy of [0, 1, -1, 2, -2]) if (canStand(dim, Math.floor(x), y0 + dy, Math.floor(z))) return { x, y: y0 + dy + 0.1, z };
  }
  return { x: l.x, y: l.y + 0.1, z: l.z };
}

const touches = (dim, t, test) => {
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    const b = get(dim, t.x + x, t.y + y, t.z + z);
    if (b && test(b.typeId)) return true;
  }
  return false;
};
/** True if something a player built touches this block. */
export const touchesBuild = (dim, t) => touches(dim, t, (id) => BUILT.test(id));
/** Breaking it would let lava out. */
export const touchesLava = (dim, t) => touches(dim, t, (id) => id.includes("lava"));

/**
 * Stairs/tunnel from `from` (feet) to within reach of block `t`.
 * @returns {{x:number,y:number,z:number,stand:any}[]|undefined} blocks to break, in order
 */
export function tunnel(dim, from, t) {
  let { x, y, z } = from;
  const out = [];
  const clear = (bx, by, bz, stand) => {
    const b = get(dim, bx, by, bz);
    if (!b || b.isLiquid) return false;
    if (passable(b)) return true;
    if (!NATURAL.has(b.typeId) || isProtected({ x: bx, y: by, z: bz }, dim.id)) return false;
    for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -1]]) {
      const n = get(dim, bx + dx, by + dy, bz + dz);
      if (!n || n.isLiquid || BUILT.test(n.typeId)) return false; // no floods, no broken walls
    }
    out.push({ x: bx, y: by, z: bz, stand });
    return true;
  };
  for (let i = 0; i < 26; i++) {
    const dx = t.x - x, dy = t.y - y, dz = t.z - z;
    if (Math.abs(dx) + Math.abs(dz) <= 1 && dy >= -1 && dy <= 3) return out;
    if (!dx && !dz) return undefined;
    const stand = { x, y, z };
    const nx = Math.abs(dx) >= Math.abs(dz) ? x + Math.sign(dx) : x;
    const nz = nx === x ? z + Math.sign(dz) : z;
    const step = dy > 1 ? 1 : dy < 0 ? -1 : 0;
    // Going up needs room above the old place, going down above the new one.
    if (step > 0 && !clear(x, y + 2, z, stand)) return undefined;
    if (step < 0 && !clear(nx, y + 1, nz, stand)) return undefined;
    if (!clear(nx, y + step + 1, nz, stand) || !clear(nx, y + step, nz, stand)) return undefined;
    if (!solid(get(dim, nx, y + step - 1, nz))) return undefined;
    [x, y, z] = [nx, y + step, nz];
  }
  return undefined;
}
