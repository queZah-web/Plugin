// Shapes of everything the sea left behind. Pure: no game calls, so they can be drawn outside the game.
// Every plan yields [l, h, w, block, states?] with l along the landmark, h up from its ground, w across.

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
  for (let l = -16; l <= 16; l++) {
    for (let h = 0; h <= top(l) + 6; h++) {
      const b = half(l, Math.min(h, 6));
      for (let w = -b; w <= b; w++) {
        const shell = h <= top(l) && (Math.abs(w) === b || Math.abs(w) > half(l, h - 1) || l === 16);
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
  yield [12, 5, 1, "spruce_planks"]; // the locker up here always has a board under it
  // snapped mast, lying off the port side
  for (let h = 6; h <= 10; h++) yield [-6, h, 0, "dark_oak_log"];
  for (let i = 0; i < 7; i++) yield [-6 + (i >> 2), 1, gash * (7 + i), "dark_oak_wood"];
  for (let i = 0; i < 9; i++) yield [Math.floor(r() * 28) - 14, 1, (r() < 0.5 ? -1 : 1) * (7 + Math.floor(r() * 3)), r() < 0.5 ? "waxed_weathered_copper" : "cobbled_deepslate"];
}


const pick = (r, ...pairs) => { let x = r(); for (const [id, p] of pairs) if ((x -= p) < 0) return id; return pairs[0][0]; };
const COPPER = [["waxed_weathered_copper", 0.4], ["waxed_oxidized_copper", 0.3], ["waxed_exposed_copper", 0.2], ["brown_terracotta", 0.1]];
const ROOF = [["waxed_weathered_cut_copper", 0.7], ["waxed_oxidized_cut_copper", 0.2], ["air", 0.1]];

/** A slab whose top face is at height s (halves only). */
const tread = (l, s, w) => (Number.isInteger(s) ? [l, s - 1, w, "deepslate_tile_slab", { "minecraft:vertical_half": "top" }] : [l, Math.floor(s), w, "deepslate_tile_slab", { "minecraft:vertical_half": "bottom" }]);

export const TOWER = { top: 31, turn: 8 };
/** Heights of the spiral walkway at one spot of the stairwell. */
export function treads(l, w) {
  const a = ((Math.atan2(w, l) / (Math.PI * 2)) + 1) % 1, out = [];
  for (let n = 0; ; n++) {
    const s = Math.round(((a + n) * TOWER.turn + 1) * 2) / 2;
    if (s > TOWER.top) return out;
    out.push(s);
  }
}

export function* lighthouse(r) {
  const T = TOWER.top;
  for (let l = -10; l <= 10; l++) for (let w = -10; w <= 10; w++) {
    const rho = Math.hypot(l, w);
    if (rho > 10.2) continue;
    yield [l, 0, w, rho > 9 && r() < 0.4 ? "gravel" : pick(r, ["polished_deepslate", 0.5], ["cobbled_deepslate", 0.3], ["tuff", 0.2])];
    for (let h = 1; h <= T + 7; h++) yield [l, h, w, "air"];
    if (rho <= 1.2) {
      for (let h = 1; h < T; h++) yield [l, h, w, "polished_deepslate"];
      for (let h = T; h < T + 3; h++) yield [l, h, w, "shroomlight"];
    } else if (rho <= 4.6) {
      const steps = treads(l, w), last = steps[steps.length - 1];
      for (const s of steps) if (s > 1) yield tread(l, s, w);
      if (!(last > T - 3)) yield [l, T - 1, w, "spruce_planks"];
    } else if (rho <= 5.8) {
      for (let h = 1; h < T; h++) {
        const band = Math.floor((h - 1) / 5) % 2, hole = h > 6 && r() < 0.035;
        const slit = h % 8 === 5 && (l === 0 || w === 0);
        if (!hole && !slit) yield [l, h, w, band ? pick(r, ["orange_terracotta", 0.75], ["hardened_clay", 0.15], ["brown_terracotta", 0.1]) : pick(r, ["calcite", 0.7], ["diorite", 0.2], ["polished_diorite", 0.1])];
      }
      yield [l, T - 1, w, "waxed_weathered_cut_copper"];
      if (!(w === 0 || l === 0)) for (let h = T; h < T + 4; h++) if (r() > 0.18) yield [l, h, w, "light_gray_stained_glass"];
    } else if (rho <= 7.6) {
      yield [l, T - 1, w, "waxed_weathered_cut_copper"];
      if (rho > 6.8 && r() > 0.12) yield [l, T, w, "iron_bars"];
      if (rho < 6.8) for (let h = 1; h <= 2; h++) yield [l, h, w, "polished_deepslate"];
    }
    if (rho <= 6.2) yield [l, T + 4, w, "waxed_oxidized_cut_copper"];
    if (rho <= 4) yield [l, T + 5, w, "waxed_oxidized_cut_copper"];
    if (rho <= 1.6) yield [l, T + 6, w, "waxed_oxidized_copper"];
  }
  for (let l = 4; l <= 7; l++) for (let w = 0; w <= 1; w++) for (let h = 1; h <= 3; h++) if (h < 3 || w === 0) yield [l, h, w, "air"];
}

function* shed(r, l0, l1, w0, w1, open) {
  for (let l = l0; l <= l1; l++) for (let w = w0; w <= w1; w++) {
    const wall = l === l0 || l === l1 || w === w0 || w === w1;
    const mid = Math.abs(l - (l0 + l1) / 2) < 2 && w === open;
    yield [l, 0, w, pick(r, ["spruce_planks", 0.8], ["dark_oak_planks", 0.2])];
    for (let h = 1; h <= 4; h++) {
      if (!wall || (mid && h < 4)) yield [l, h, w, "air"];
      else if ((l - l0) % 4 === 0) yield [l, h, w, "dark_oak_wood"];
      else yield [l, h, w, h === 3 && (l - l0) % 4 === 2 ? "iron_bars" : pick(r, ["waxed_exposed_cut_copper", 0.6], ["waxed_weathered_cut_copper", 0.25], ["brown_terracotta", 0.15])];
    }
    yield [l, 5, w, pick(r, ...ROOF)];
  }
}

export function* drydock(r) {
  const L = 27, W = 17;
  for (let l = -L; l <= L; l++) for (let w = -W; w <= W; w++) {
    for (let h = 1; h <= 17; h++) yield [l, h, w, "air"];
    const basin = Math.abs(l) <= 21 && Math.abs(w) <= 8, rim = Math.abs(l) <= 22 && Math.abs(w) <= 9;
    if (basin) {
      yield [l, -6, w, pick(r, ["stone_bricks", 0.5], ["mossy_stone_bricks", 0.2], ["cracked_stone_bricks", 0.2], ["gravel", 0.1])];
      for (let h = -5; h <= 0; h++) yield [l, h, w, "air"];
    } else if (rim) {
      for (let h = -6; h < 0; h++) yield [l, h, w, h === -3 ? "polished_deepslate" : "deepslate_bricks"];
      yield [l, 0, w, (l + w) % 6 < 3 ? "orange_terracotta" : "polished_deepslate"];
    } else yield [l, 0, w, pick(r, ["smooth_stone", 0.5], ["andesite", 0.25], ["gravel", 0.15], ["cobbled_deepslate", 0.1])];
  }
  // the hull that never got finished
  for (const [l, h, w, id] of hullPlan(r)) if (Math.abs(w) <= 6) yield [l, h - 5, w, id];
  // way down
  for (let w = 7; w <= 8; w++) for (let l = -20; l <= -9; l++) {
    const s = -5 + (l + 21) / 2;
    for (let h = -5; h < Math.floor(s); h++) yield [l, h, w, "deepslate_bricks"];
    yield tread(l, s, w);
  }
  for (let h = -5; h <= 0; h++) yield [21, h, -7, "ladder"];
  // gantry crane
  for (const l of [4, 5]) for (const s of [-1, 1]) for (let h = 1; h <= 14; h++) {
    yield [l, h, 12 * s, h % 5 === 0 ? "polished_deepslate" : "orange_terracotta"];
    if (h < 4) yield [l + (l === 4 ? -1 : 1), h, 12 * s, "polished_deepslate"];
  }
  for (let w = -14; w <= 14; w++) { yield [4, 15, w, "orange_terracotta"]; yield [5, 15, w, "orange_terracotta"]; if (w % 3 === 0) yield [4, 16, w, "iron_bars"]; }
  for (let l = 3; l <= 6; l++) for (let w = 6; w <= 8; w++) yield [l, 16, w, "waxed_weathered_cut_copper"];
  for (let h = 10; h <= 14; h++) yield [4, h, -3, "iron_bars"];
  for (let l = 3; l <= 5; l++) for (let w = -4; w <= -2; w++) for (let h = 8; h <= 9; h++) yield [l, h, w, pick(r, ...COPPER)];
  yield* shed(r, -25, -13, 11, 16, 11);
  yield* shed(r, 13, 25, -16, -11, -11);
}

function* tank(r, cl, cw, R, H, gash) {
  for (let l = -R; l <= R; l++) for (let w = -R; w <= R; w++) {
    const rho = Math.hypot(l, w);
    if (rho > R + 0.3) continue;
    const shell = rho > R - 0.8;
    yield [cl + l, 0, cw + w, "polished_deepslate"];
    for (let h = 1; h <= H; h++) {
      const cut = gash && h < 4 && l * gash > R - 1.8 && Math.abs(w) < 2;
      if (cut || (!shell && h < H)) yield [cl + l, h, cw + w, "air"];
      else yield [cl + l, h, cw + w, h % 4 === 0 ? "polished_deepslate" : pick(r, ...COPPER)];
    }
    if (rho > R - 0.8 && r() > 0.3) yield [cl + l, H + 1, cw + w, "iron_bars"];
  }
}

export function* brineworks(r) {
  const L = 24, W = 18;
  for (let l = -L; l <= L; l++) for (let w = -W; w <= W; w++) {
    for (let h = 1; h <= 22; h++) if (h < 13 || Math.hypot(l, w) < 4) yield [l, h, w, "air"];
    yield [l, 0, w, pick(r, ["hollow:salt_crust", 0.6], ["calcite", 0.2], ["gravel", 0.2])];
  }
  // evaporation pans
  for (const l0 of [-22, -12]) for (const w0 of [-16, -5, 6]) for (let l = 0; l <= 8; l++) for (let w = 0; w <= 9; w++) {
    const edge = l === 0 || l === 8 || w === 0 || w === 9;
    yield [l0 + l, -1, w0 + w, "hollow:salt_crust"];
    yield [l0 + l, 0, w0 + w, edge ? "smooth_stone" : r() < 0.35 ? "hollow:salt_crust" : "water"];
  }
  yield* tank(r, 6, -11, 4, 9, 1);
  yield* tank(r, 17, -11, 4, 9, 0);
  yield* tank(r, 6, 11, 4, 7, 1);
  for (let l = 10; l <= 13; l++) yield [l, 6, -11, "waxed_exposed_copper"];
  for (let w = -7; w <= 7; w++) yield [6, 5, w, "waxed_exposed_copper"];
  for (let h = 1; h <= 4; h++) yield [6, h, 0, "polished_deepslate"];
  // stack
  for (let l = -1; l <= 1; l++) for (let w = -1; w <= 1; w++) for (let h = 1; h <= 19; h++) {
    if (l || w) yield [l, h, w, h % 6 > 3 ? "calcite" : pick(r, ["brick_block", 0.7], ["brown_terracotta", 0.3])];
    else if (h === 18) yield [l, h, w, "campfire"];
    else if (h < 18) yield [l, h, w, "brick_block"];
  }
  // pump house
  for (let l = 12; l <= 23; l++) for (let w = 4; w <= 15; w++) {
    const wall = l === 12 || l === 23 || w === 4 || w === 15, gate = l === 12 && w >= 8 && w <= 10;
    yield [l, 0, w, (l + w) % 2 ? "polished_deepslate" : "smooth_stone"];
    for (let h = 1; h <= 5; h++) {
      if (!wall || (gate && h < 4)) yield [l, h, w, "air"];
      else yield [l, h, w, h === 3 && (l + w) % 4 === 1 ? "iron_bars" : pick(r, ["stone_bricks", 0.6], ["cracked_stone_bricks", 0.25], ["mossy_stone_bricks", 0.15])];
    }
    yield [l, 6, w, pick(r, ...ROOF)];
  }
  for (let w = 6; w <= 13; w++) for (let h = 1; h <= 2; h++) if (w !== 9) yield [18, h, w, w % 2 ? "waxed_exposed_copper" : "polished_deepslate"];
}

/** loot: [l, h, w, block]   guards: [l, h, w, kind]   reach: half size used to level the ground and to load it */
export const SITES = {
  lighthouse: {
    plan: lighthouse, reach: [10, 10], floor: 0,
    loot: [[3, 31, 1, "locker"], [3, 31, -1, "locker"], [2, 31, 3, "locker"], [-8, 1, 3, "drum"], [-7, 1, 5, "drum"], [3, 1, -8, "drum_tar"]],
    guards: [[8, 1, 4, "deckhand"], [-8, 1, -2, "deckhand"], [0, 31, 6, "gunner"], [-6, 31, 0, "gunner"]],
  },
  drydock: {
    plan: drydock, reach: [27, 17], floor: -6, breaker: [-22, 1, 14],
    loot: [[-15, 1, 15, "locker"], [-18, 1, 15, "locker"], [23, 1, -15, "strongbox"], [15, 1, -15, "locker"], [12, 1, 1, "locker"], [-9, -4, 1, "locker"],
      [18, -5, 5, "drum"], [19, -5, 4, "drum"], [-18, -5, -5, "drum_tar"], [-17, -5, -6, "drum"], [25, 1, 8, "drum"], [24, 1, 9, "drum_tar"]],
    guards: [[-19, 1, 9.9, "deckhand"], [10, 1, 12, "deckhand"], [16, -5, 5, "deckhand"], [-12, 1, -13, "gunner"], [24, 1, 4, "gunner"], [19, 1, -10, "bosun"]],
  },
  brineworks: {
    plan: brineworks, reach: [24, 18], floor: -1, fumes: 30,
    loot: [[21, 1, 13, "strongbox"], [21, 1, 6, "locker"], [14, 1, 14, "locker"], [6, 1, -11, "locker"], [6, 1, 12, "locker"], [6, 1, 10, "drum_tar"], [11, 1, -4, "drum"], [12, 1, -3, "drum"], [-3, 1, 4, "drum_tar"]],
    guards: [[10, 1, 3, "deckhand"], [2, 1, -6, "deckhand"], [-3, 1, 12, "gunner"], [20, 1, 0, "gunner"], [15, 1, 9, "bosun"]],
  },
};
