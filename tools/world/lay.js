// Lays out the ready-made world: every landmark, every wreck, and the lantern roads between them. Runs once, on a server, with nobody in it.
import "./main.js";
import { world, system, BlockPermutation } from "@minecraft/server";
import { CHARTER, SITE, WRECK } from "./config.js";
import { SITES } from "./plans.js";
import * as sites from "./sites.js";
import * as wreck from "./wreck.js";
import { groundAt, LEAVES } from "./scatter.js";
import { mapHalf } from "./edge.js";
import { closeArea, mapSeed, openArea, overworld, rng, work } from "./util.js";

const say = (k, v) => console.warn(`[W] ${k} ${typeof v === "string" ? v : JSON.stringify(v)}`);
async function pool(n, jobs) { const q = [...jobs]; await Promise.all(Array.from({ length: n }, async () => { while (q.length) await q.shift()(); })); }
const squares = [];
CHARTER.forEach((row, z) => row.forEach((k, x) => { if (k) squares.push([x - 2, z - 2]); }));

/** Which squares a road joins: a ring round the middle, a ring round the outside, and spokes. */
function links() {
  const out = [], ring = (n) => { const r = []; for (let i = -n; i < n; i++) r.push([i, -n]); for (let i = -n; i < n; i++) r.push([n, i]); for (let i = n; i > -n; i--) r.push([i, n]); for (let i = n; i > -n; i--) r.push([-n, i]); return r; };
  for (const n of [1, 2]) { const r = ring(n); r.forEach((a, i) => out.push([a, r[(i + 1) % r.length]])); }
  for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { out.push([[0, 0], [x, z]]); out.push([[x, z], [x * 2, z * 2]]); }
  return out;
}
const centre = () => { const { x, y, z } = world.getDefaultSpawnLocation(); return { x, y, z }; };
/** Roads meet a landmark at whichever end faces the other one. */
function gate(g, to) {
  const s = sites.site(...g);
  if (!s || s.none) return centre();
  const L = SITES[s.kind].reach[0] + 2, ends = [-L, L].map((l) => ({ x: s.x + (s.ax ? l : 0), y: s.y, z: s.z + (s.ax ? 0 : l) }));
  return ends.sort((a, b) => Math.hypot(a.x - to.x, a.z - to.z) - Math.hypot(b.x - to.x, b.z - to.z))[0];
}
function route(a, b, r) {
  const mid = (g) => { const s = sites.site(...g); return s && !s.none ? s : centre(); };
  const p = gate(a, mid(b)), q = gate(b, mid(a)), len = Math.hypot(q.x - p.x, q.z - p.z), n = Math.ceil(len), nx = -(q.z - p.z) / len, nz = (q.x - p.x) / len;
  const bend = (r() - 0.5) * 60, sway = 6 + r() * 8, ph = r() * 6, pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, e = Math.sin(Math.PI * u), off = bend * e + Math.sin(u * 9 + ph) * sway * e;
    pts.push({ x: p.x + (q.x - p.x) * u + nx * off, z: p.z + (q.z - p.z) * u + nz * off });
  }
  // round the outside of whatever stands in the way
  const things = [];
  for (const g of squares) { const s = sites.site(...g); if (s && !s.none) things.push([s, Math.hypot(...SITES[s.kind].reach) + 5, [a, b].some((k) => k.join() === g.join())]); }
  for (const w of wrecks) things.push([w, 27, false]);
  for (const [i, c] of pts.entries()) for (const [s, gap, end] of things) {
    const d = Math.hypot(c.x - s.x, c.z - s.z), g = end ? Math.min(gap, Math.max(0, Math.min(i, n - i))) : gap;
    if (d < g && d > 0.1) { c.x = s.x + ((c.x - s.x) / d) * g; c.z = s.z + ((c.z - s.z) / d) * g; }
  }
  // even steps again after the pushing
  const out = [pts[0]];
  for (const c of pts.slice(1)) { const l = out[out.length - 1], d = Math.hypot(c.x - l.x, c.z - l.z); for (let k = 1; k <= Math.ceil(d); k++) out.push({ x: l.x + ((c.x - l.x) * k) / Math.ceil(d), z: l.z + ((c.z - l.z) * k) / Math.ceil(d) }); }
  return { pts: out, from: p.y, to: q.y };
}

const wrecks = [];
const PERM = {};
const perm = (id, s) => (PERM[id + JSON.stringify(s ?? 0)] ??= BlockPermutation.resolve(`minecraft:${id}`, s));
function* pave(dim, pts, i0, i1, st, r) {
  let n = 0;
  const last = pts.length - 1, h = (i) => { const c = pts[Math.min(last, i)]; const g = groundAt(dim, Math.floor(c.x), Math.floor(c.z)); return g?.y; };
  for (let i = i0; i < i1; i++) {
    const c = pts[i], next = pts[Math.min(last, i + 1)], prev = pts[Math.max(0, i - 1)];
    let sum = 0, k = 0;
    for (let j = 0; j <= 14; j += 2) { const y = h(i + j); if (y !== undefined) { sum += y; k++; } }
    let want = k ? sum / k : st.y;
    const rest = (last - i) * 0.45;
    want = Math.max(st.to - rest, Math.min(st.to + rest, want));
    if (i - st.turned >= 2 && Math.abs(want - st.y) > 0.6) { st.y += Math.sign(want - st.y); st.turned = i; }
    const dx = next.x - prev.x, dz = next.z - prev.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    const cells = new Map();
    for (let o = -2.5; o <= 2.5; o += 0.5) { const x = Math.floor(c.x + nx * o), z = Math.floor(c.z + nz * o); cells.set(`${x},${z}`, [x, z, Math.abs(o)]); }
    for (const [x, z, o] of cells.values()) {
      const at = { x, y: st.y, z };
      if (sites.inSite({ ...at, y: st.siteY ?? at.y }) || st.done.has(`${x},${z}`)) continue;
      st.done.add(`${x},${z}`);
      const g = groundAt(dim, x, z), high = g ? st.y - g.y : 9;
      if (o > 2 && high <= 1 && high >= -1 && r() < 0.45) continue; // ragged edge
      for (let y = 1; y <= 5; y++) { const b = dim.getBlock({ x, y: st.y + y, z }); if (b && !b.isAir) b.setType("minecraft:air"); }
      // kelp or coral left hanging over the cut
      for (let b = dim.getBlock({ x, y: st.y + 6, z }), m = 0; b && m < 14 && LEAVES.test(b.typeId); b = b.above(), m++) b.setType("minecraft:air");
      const v = r();
      dim.setBlockPermutation(at, perm(high > 3 ? (o > 2 ? "dark_oak_wood" : "spruce_planks") : v < 0.5 ? "gravel" : v < 0.8 ? "packed_mud" : "coarse_dirt"));
      if (high > 3 ? i % 9 === 0 && o > 1.5 : high > 0) for (let y = st.y - 1, m = 0; m < 24; y--, m++) {
        const b = dim.getBlock({ x, y, z });
        if (!b || (!b.isAir && !b.isLiquid && !LEAVES.test(b.typeId))) break;
        b.setPermutation(perm(high > 3 ? "dark_oak_wood" : "packed_mud"));
      }
      st.cells++; if (high > 3) st.bridge++; if (high < -5) st.tunnel++;
      if (++n % 12 === 0) yield;
    }
    if (i % 26 === 13 && !sites.inSite({ x: c.x, y: st.y, z: c.z })) {
      const s = (i / 26) % 2 < 1 ? 3 : -3, x = Math.floor(c.x + nx * s), z = Math.floor(c.z + nz * s);
      if (!st.done.has(`${x},${z}`)) {
        const g = groundAt(dim, x, z);
        if (g && Math.abs(g.y - st.y) < 4) {
          for (let b = g.above(), m = 0; m < 14 && b && !b.isAir; b = b.above(), m++) b.setType("minecraft:air");
          ["polished_deepslate", "dark_oak_fence", "dark_oak_fence", "dark_oak_fence"].forEach((id, k) => dim.setBlockPermutation({ x, y: g.y + 1 + k, z }, perm(id)));
          dim.setBlockPermutation({ x, y: g.y + 5, z }, perm("lantern", { hanging: false }));
          st.lamps++;
        }
      }
    }
  }
}
const total = { cells: 0, bridge: 0, tunnel: 0, lamps: 0, gaps: 0 };
const paved = new Set();
async function road([a, b], id) {
  const dim = overworld(), r = rng(mapSeed(), id, 404), { pts, from, to } = route(a, b, r);
  const st = { y: from, to, turned: -9, done: paved, cells: 0, bridge: 0, tunnel: 0, lamps: 0 };
  for (let i = 0; i < pts.length; i += 72) {
    const part = pts.slice(i, i + 88), xs = part.map((p) => p.x), zs = part.map((p) => p.z), area = `road:${id}`;
    const opts = { dimension: dim, from: { x: Math.floor(Math.min(...xs)) - 6, y: 0, z: Math.floor(Math.min(...zs)) - 6 }, to: { x: Math.ceil(Math.max(...xs)) + 6, y: 0, z: Math.ceil(Math.max(...zs)) + 6 } };
    let ok = false;
    for (let k = 0; k < 6 && !ok; k++) { try { ok = await openArea(area, opts); } catch { await system.waitTicks(20); } }
    if (ok) await work(pave(dim, pts, i, Math.min(pts.length, i + 72), st, r)); else total.gaps++;
    closeArea(area);
  }
  for (const k of ["cells", "bridge", "tunnel", "lamps"]) total[k] += st[k];
  say("road", { a, b, pts: pts.filter((_, i) => i % 12 === 0 || i === pts.length - 1).map((p) => [Math.round(p.x), Math.round(p.z)]) });
}

/** Where everybody wakes up: a fire, a lamp and a few drums. */
function* camp(dim, c) {
  for (let x = -6; x <= 6; x++) for (let z = -6; z <= 6; z++) {
    if (Math.hypot(x, z) > 6.3) continue;
    for (let y = 1; y < 12; y++) dim.setBlockPermutation({ x: c.x + x, y: c.y + y, z: c.z + z }, perm("air"));
    dim.setBlockPermutation({ x: c.x + x, y: c.y, z: c.z + z }, perm(Math.hypot(x, z) < 3 ? "gravel" : (x * 7 + z * 3) % 4 ? "packed_mud" : "coarse_dirt"));
    for (let y = c.y - 1; y > c.y - 10; y--) { const b = dim.getBlock({ x: c.x + x, y, z: c.z + z }); if (b && !b.isAir) break; b?.setPermutation(perm("packed_mud")); }
    yield;
  }
  const put = (x, y, z, id, s) => dim.setBlockPermutation({ x: c.x + x, y: c.y + y, z: c.z + z }, id.includes(":") ? BlockPermutation.resolve(id, s) : perm(id, s));
  put(0, 1, -3, "campfire");
  for (const [x, z] of [[-2, -4], [2, -4], [-3, -2], [3, -2]]) put(x, 1, z, "stripped_spruce_log");
  for (let y = 1; y <= 5; y++) put(-5, y, 0, "dark_oak_fence");
  put(-4, 5, 0, "dark_oak_fence"); put(-4, 4, 0, "lantern", { hanging: true });
  put(4, 1, 2, "hollow:drum"); put(5, 1, 1, "hollow:drum"); put(4, 1, -1, "hollow:drum_tar");
}

async function main() {
  const dim = overworld(), t0 = Date.now(), time = () => Math.round((Date.now() - t0) / 1000);
  await openArea("camp", { dimension: dim, from: { x: -20, y: 0, z: -20 }, to: { x: 20, y: 0, z: 20 } });
  const g = groundAt(dim, 0, 0) ?? dim.getTopmostBlock({ x: 0, z: 0 });
  world.setDefaultSpawnLocation({ x: 0, y: g.y + 1, z: 0 });
  await work(camp(dim, { x: 0, y: g.y, z: 0 }));
  closeArea("camp");
  say("camp", { y: g.y });
  await pool(3, squares.map(([x, z]) => async () => { for (let k = 0; k < 5 && !sites.site(x, z); k++) await sites.settle(x, z).catch((e) => say("err", `${e}`)); say("site", { g: [x, z], ...sites.site(x, z), loot: undefined, men: undefined }); }));
  say("time", `sites ${time()}s`);
  const jobs = [], R = Math.floor(mapHalf() / WRECK.grid) + 1;
  for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
    const c = wreck.candidates(x, z)[0];
    if (Math.abs(c.x) < mapHalf() - 60 && Math.abs(c.z) < mapHalf() - 60) jobs.push(async () => {
      for (let k = 0; k < 4 && !wreck.site(x, z); k++) await wreck.settle(x, z).catch((e) => say("err", `${e}`));
      const w = wreck.site(x, z); if (!w) say("open", { x, z }); if (w && !w.none) { wrecks.push(w); say("wreck", { x: w.x, z: w.z }); }
    });
  }
  if (globalThis.PROBE) { say("DONE", `${time()}s`); return; }
  await pool(3, jobs);
  say("time", `wrecks ${wrecks.length}/${jobs.length} ${time()}s`);
  // one after another where they share ground is not needed: `paved` keeps the first one's surface
  await pool(3, links().map((l, i) => () => road(l, i).catch((e) => say("err", `road ${i} ${e} ${e?.stack}`))));
  say("roads", total);
  Object.assign(world.gameRules, { showCoordinates: true, doInsomnia: false, tntExplodes: false });
  world.setTimeOfDay(1000);
  say("DONE", `${time()}s`);
}
world.afterEvents.worldLoad.subscribe(() => system.runTimeout(() => main().catch((e) => say("DONE", `crashed ${e}\n${e?.stack}`)), 40));
