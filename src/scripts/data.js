// Recipes, salvage values and loot. `study` = brass it costs to learn the plan at a bench.
const H = (n) => `hollow:${n}`;

/** tier 0 can be made anywhere from the logbook */
export const RECIPES = [
  { id: "shale_hatchet", cat: "tools", tier: 0, secs: 6, need: { [H("timber")]: 15, [H("shale")]: 10 } },
  { id: "shale_pick", cat: "tools", tier: 0, secs: 6, need: { [H("timber")]: 20, [H("shale")]: 12 } },
  { id: "gaff", cat: "tools", tier: 0, secs: 8, need: { [H("timber")]: 22, [H("shale")]: 5, [H("fibre")]: 6 } },
  { id: "tarcloth", cat: "supplies", tier: 0, secs: 4, need: { [H("fibre")]: 8, [H("brine")]: 5 } },
  { id: "bandage", cat: "supplies", tier: 0, secs: 4, need: { [H("tarcloth")]: 2 } },
  { id: "rivet", amount: 8, cat: "ammo", tier: 0, secs: 4, need: { [H("bar")]: 1, [H("flash")]: 2 } },
  { id: "flash", amount: 4, cat: "ammo", tier: 0, secs: 5, need: { [H("brine")]: 3, [H("tar")]: 1 } },
  { id: "rigging_mallet", cat: "building", tier: 0, secs: 6, need: { [H("timber")]: 20 } },
  { id: "timber_door", cat: "building", tier: 0, secs: 8, need: { [H("timber")]: 30, [H("fibre")]: 4 } },
  { id: "kelp_cake", cat: "supplies", tier: 0, secs: 4, need: { [H("fibre")]: 8, [H("brine")]: 2 } },
  { id: "chart", cat: "supplies", tier: 0, secs: 5, need: { [H("fibre")]: 6, [H("tar")]: 1 } },
  { id: "mooring_post", cat: "building", tier: 0, secs: 15, need: { [H("timber")]: 60, [H("shale")]: 20 } },
  { id: "stall", cat: "stations", tier: 0, secs: 15, need: { [H("timber")]: 50, [H("fibre")]: 12, [H("brass")]: 15 } },
  { id: "bench_1", cat: "stations", tier: 0, secs: 20, need: { [H("timber")]: 70, [H("shale")]: 30, [H("brass")]: 10 } },

  { id: "iron_hatchet", cat: "tools", tier: 1, secs: 18, study: 30, need: { [H("timber")]: 18, [H("bar")]: 6, [H("sprocket")]: 1 } },
  { id: "iron_pick", cat: "tools", tier: 1, secs: 18, study: 30, need: { [H("timber")]: 22, [H("bar")]: 8, [H("pipe")]: 1 } },
  { id: "furnace", out: "minecraft:furnace", cat: "stations", tier: 1, secs: 10, need: { [H("shale")]: 40, [H("tar")]: 2 } },
  { id: "chest", out: "minecraft:chest", cat: "stations", tier: 1, secs: 6, need: { [H("timber")]: 28, [H("bar")]: 1 } },
  { id: "torch", out: "minecraft:torch", amount: 4, cat: "supplies", tier: 1, secs: 3, need: { [H("timber")]: 3, [H("tar")]: 1 } },
  { id: "bench_2", cat: "stations", tier: 1, secs: 40, need: { [H("bar")]: 22, [H("brass")]: 90, [H("sprocket")]: 3 } },

  { id: "signal_lock", cat: "building", tier: 1, secs: 12, need: { [H("bar")]: 6, [H("brass")]: 5 } },
  { id: "bulkhead_door", cat: "building", tier: 1, secs: 20, need: { [H("bar")]: 24, [H("sprocket")]: 1 } },
  { id: "rivet_pistol", cat: "arms", tier: 1, secs: 25, need: { [H("bar")]: 12, [H("timber")]: 10, [H("pipe")]: 1, [H("lockwork")]: 1 } },
  { id: "deck_sweeper", cat: "arms", tier: 1, secs: 25, study: 40, need: { [H("bar")]: 14, [H("timber")]: 24, [H("pipe")]: 2 } },
  { id: "scrapshot", amount: 4, cat: "ammo", tier: 1, secs: 5, need: { [H("shale")]: 4, [H("bar")]: 1, [H("flash")]: 3 } },
  { id: "tar_pot", amount: 2, cat: "charges", tier: 1, secs: 8, need: { [H("tar")]: 6, [H("shale")]: 6, [H("fibre")]: 4 } },
  { id: "oilskin_hood", cat: "armour", tier: 1, secs: 10, need: { [H("tarcloth")]: 5 } },
  { id: "oilskin_coat", cat: "armour", tier: 1, secs: 14, need: { [H("tarcloth")]: 9, [H("fibre")]: 6 } },
  { id: "oilskin_trousers", cat: "armour", tier: 1, secs: 12, need: { [H("tarcloth")]: 7 } },
  { id: "oilskin_boots", cat: "armour", tier: 1, secs: 8, need: { [H("tarcloth")]: 4, [H("tar")]: 1 } },

  { id: "winch_gun", cat: "arms", tier: 2, secs: 40, study: 80, need: { [H("bar")]: 24, [H("pipe")]: 1, [H("spring")]: 2, [H("lockwork")]: 1 } },
  { id: "lineman_rifle", cat: "arms", tier: 2, secs: 45, study: 90, need: { [H("bar")]: 28, [H("timber")]: 30, [H("pipe")]: 3, [H("lockwork")]: 1 } },
  { id: "long_bolt", amount: 6, cat: "ammo", tier: 2, secs: 6, need: { [H("bar")]: 2, [H("flash")]: 4 } },
  { id: "limpet", cat: "charges", tier: 2, secs: 30, study: 90, need: { [H("flash")]: 24, [H("bar")]: 8, [H("tar")]: 4, [H("lockwork")]: 1 } },
  { id: "muffler", cat: "arms", tier: 2, secs: 15, need: { [H("pipe")]: 1, [H("tarcloth")]: 3 } },
  { id: "spyglass_sight", cat: "arms", tier: 2, secs: 20, study: 50, need: { [H("brine")]: 8, [H("brass")]: 20, [H("plate")]: 1 } },
  { id: "deep_drum", cat: "arms", tier: 2, secs: 20, study: 50, need: { [H("bar")]: 8, [H("spring")]: 2, [H("plate")]: 1 } },
  { id: "diver_helm", cat: "armour", tier: 2, secs: 25, study: 60, need: { [H("bar")]: 10, [H("plate")]: 2, [H("tarcloth")]: 3 } },
  { id: "diver_plate", cat: "armour", tier: 2, secs: 30, study: 70, need: { [H("bar")]: 18, [H("plate")]: 4, [H("tarcloth")]: 4 } },
  { id: "diver_greaves", cat: "armour", tier: 2, secs: 28, study: 60, need: { [H("bar")]: 14, [H("plate")]: 3, [H("tarcloth")]: 3 } },
  { id: "diver_boots", cat: "armour", tier: 2, secs: 20, study: 40, need: { [H("bar")]: 8, [H("plate")]: 2, [H("tarcloth")]: 2 } },
  { id: "plate", cat: "parts", tier: 2, secs: 12, need: { [H("bar")]: 4, [H("tar")]: 1 } },
  { id: "spring", cat: "parts", tier: 2, secs: 12, study: 45, need: { [H("bar")]: 4, [H("brass")]: 12 } },
  { id: "sprocket", cat: "parts", tier: 2, secs: 14, study: 45, need: { [H("bar")]: 4, [H("brass")]: 12 } },
  { id: "bench_3", cat: "stations", tier: 2, secs: 60, need: { [H("bar")]: 55, [H("brass")]: 240, [H("spring")]: 4, [H("plate")]: 6 } },

  { id: "depth_charge", cat: "charges", tier: 3, secs: 60, study: 180, need: { [H("flash")]: 64, [H("bar")]: 24, [H("plate")]: 3, [H("lockwork")]: 2 } },
  { id: "gale_carbine", cat: "arms", tier: 3, secs: 60, study: 160, need: { [H("bar")]: 40, [H("plate")]: 2, [H("spring")]: 4, [H("lockwork")]: 2 } },
  { id: "steel_hatchet", cat: "tools", tier: 3, secs: 30, study: 110, need: { [H("bar")]: 15, [H("spring")]: 2, [H("plate")]: 2 } },
  { id: "steel_pick", cat: "tools", tier: 3, secs: 30, study: 110, need: { [H("bar")]: 18, [H("spring")]: 2, [H("plate")]: 3 } },
].map((r) => ({ out: H(r.id), amount: 1, ...r }));

export const CATEGORIES = ["tools", "building", "arms", "ammo", "charges", "armour", "supplies", "parts", "stations"];
export const recipe = (id) => RECIPES.find((r) => r.id === id);

/** What the breaker tears out of one item. Fractions are a chance for one more. */
export const SALVAGE = {
  [H("sprocket")]: { [H("brass")]: 8, [H("bar")]: 2 },
  [H("spring")]: { [H("brass")]: 8, [H("bar")]: 1.5 },
  [H("pipe")]: { [H("brass")]: 4, [H("bar")]: 2.5 },
  [H("plate")]: { [H("brass")]: 3, [H("bar")]: 3 },
  [H("tarcloth")]: { [H("fibre")]: 4 },
  [H("lockwork")]: { [H("brass")]: 14, [H("bar")]: 3 },
  [H("harbour_seal")]: { [H("brass")]: 10 },
  [H("hardtack")]: {}, [H("mud_eel")]: {}, [H("kelp_cake")]: {}, [H("chart")]: {}, [H("rivet")]: {}, [H("scrapshot")]: {}, [H("long_bolt")]: {}, [H("flash")]: {}, [H("tar_pot")]: {}, [H("limpet")]: {}, [H("depth_charge")]: {}, // powder does not go in the breaker
};
for (const r of RECIPES) {
  if (SALVAGE[r.out] || !r.out.startsWith("hollow:")) continue;
  SALVAGE[r.out] = Object.fromEntries(Object.entries(r.need).map(([id, n]) => [id, n / 2 / r.amount]));
}

/** [item, min, max, weight] */
export const LOOT = {
  drum: {
    always: [["brass", 3, 6]], rolls: [1, 2],
    pool: [["pipe", 1, 1, 14], ["sprocket", 1, 1, 9], ["spring", 1, 1, 6], ["plate", 1, 2, 12], ["hardtack", 1, 2, 12], ["tarcloth", 2, 4, 16], ["fibre", 6, 14, 14], ["bar", 1, 3, 12], ["rivet", 4, 10, 8], ["lockwork", 1, 1, 2]],
  },
  drum_tar: {
    always: [["tar", 3, 7], ["brass", 1, 3]], rolls: [0, 1],
    pool: [["tar", 2, 4, 10], ["tarcloth", 1, 2, 6], ["pipe", 1, 1, 4]],
  },
  locker: {
    always: [["brass", 12, 24]], rolls: [2, 4],
    pool: [["sprocket", 1, 3, 16], ["spring", 1, 2, 12], ["pipe", 1, 3, 14], ["plate", 2, 4, 14], ["bandage", 1, 3, 12], ["hardtack", 2, 4, 12], ["bar", 4, 9, 12],
      ["iron_hatchet", 1, 1, 6], ["iron_pick", 1, 1, 6], ["steel_hatchet", 1, 1, 1], ["steel_pick", 1, 1, 1],
      ["lockwork", 1, 1, 10], ["rivet", 12, 24, 12], ["scrapshot", 4, 10, 8], ["long_bolt", 6, 14, 5],
      ["rivet_pistol", 1, 1, 5], ["deck_sweeper", 1, 1, 4], ["winch_gun", 1, 1, 2], ["lineman_rifle", 1, 1, 1],
      ["tar_pot", 1, 3, 6], ["limpet", 1, 1, 2], ["spyglass_sight", 1, 1, 3], ["deep_drum", 1, 1, 3], ["diver_helm", 1, 1, 2], ["diver_plate", 1, 1, 1]],
  },
};

LOOT.strongbox = {
  always: [["brass", 45, 80], ["lockwork", 1, 2]], rolls: [4, 5],
  pool: [["winch_gun", 1, 1, 9], ["lineman_rifle", 1, 1, 8], ["gale_carbine", 1, 1, 4], ["long_bolt", 18, 36, 12], ["limpet", 1, 2, 10], ["depth_charge", 1, 1, 2],
    ["diver_helm", 1, 1, 7], ["diver_plate", 1, 1, 6], ["diver_greaves", 1, 1, 6], ["spring", 2, 5, 10], ["plate", 4, 8, 10], ["spyglass_sight", 1, 1, 6], ["deep_drum", 1, 1, 6], ["steel_pick", 1, 1, 4]],
};
/** What the crew carries. */
LOOT.deckhand = { always: [["brass", 1, 4]], rolls: [1, 1], pool: [["fibre", 2, 6, 10], ["hardtack", 1, 2, 12], ["tarcloth", 1, 2, 10], ["bandage", 1, 1, 6], ["gaff", 1, 1, 2]] };
LOOT.gunner = { always: [["rivet", 4, 10], ["brass", 2, 5]], rolls: [0, 1], pool: [["rivet_pistol", 1, 1, 3], ["lockwork", 1, 1, 3], ["bandage", 1, 1, 6], ["tar_pot", 1, 1, 4]] };
LOOT.bosun = { always: [["harbour_seal", 1, 1], ["brass", 15, 30]], rolls: [2, 3], pool: [["long_bolt", 6, 14, 8], ["plate", 1, 3, 10], ["spring", 1, 2, 8], ["diver_boots", 1, 1, 4], ["limpet", 1, 1, 3]] };

export function rollLoot(name) {
  const { always, rolls, pool } = LOOT[name];
  const pick = ([id, a, b]) => [H(id), a + Math.floor(Math.random() * (b - a + 1))];
  const out = always.map(pick);
  const total = pool.reduce((s, e) => s + e[3], 0);
  for (let i = rolls[0] + Math.floor(Math.random() * (rolls[1] - rolls[0] + 1)); i > 0; i--) {
    let w = Math.random() * total;
    out.push(pick(pool.find((e) => (w -= e[3]) < 0) ?? pool[0]));
  }
  return out;
}

export const NODES = {
  [H("node_shale")]: { item: H("shale"), base: 7, tool: "pick", hit: "hit.stone", crack: "dig.stone" },
  [H("node_bloom")]: { item: H("bloom"), base: 4, tool: "pick", extra: [H("shale"), 2], hit: "hit.stone", crack: "dig.deepslate" },
  [H("node_brine")]: { item: H("brine"), base: 4, tool: "pick", hit: "hit.amethyst_block", crack: "break.amethyst_block" },
  [H("node_timber")]: { item: H("timber"), base: 8, tool: "hatchet", hit: "hit.wood", crack: "dig.wood" },
};
export const TOOL_POWER = { shale: 1, iron: 1.7, steel: 2.4 };

/** rate, reload: ticks. spread: degrees. near: full damage up to here, then it fades to 45% at range. */
export const GUNS = {
  [H("rivet_pistol")]: { ammo: H("rivet"), mag: 9, rate: 5, dmg: 5, spread: 1.3, near: 16, range: 42, kick: 0.22, reload: 28, sound: "pistol" },
  [H("deck_sweeper")]: { ammo: H("scrapshot"), mag: 2, rate: 9, dmg: 1.9, pellets: 8, spread: 5.5, near: 7, range: 24, kick: 0.6, reload: 38, sound: "sweeper" },
  [H("winch_gun")]: { ammo: H("rivet"), mag: 26, rate: 3, auto: true, dmg: 3, spread: 2.4, near: 14, range: 44, kick: 0.16, reload: 42, sound: "winch" },
  [H("lineman_rifle")]: { ammo: H("long_bolt"), mag: 5, rate: 16, dmg: 11, spread: 0.35, near: 50, range: 96, kick: 0.5, reload: 50, sound: "rifle" },
  [H("gale_carbine")]: { ammo: H("long_bolt"), mag: 24, rate: 4, auto: true, dmg: 5, spread: 1.4, near: 32, range: 72, kick: 0.26, reload: 46, sound: "carbine" },
};
/** Each fitting trades something for what it gives. */
export const FITTINGS = {
  [H("spyglass_sight")]: { aim: 0.45, zoom: 38 },
  [H("muffler")]: { quiet: 0.3, dmg: 0.9 },
  [H("deep_drum")]: { mag: 1.5, reload: 1.35 },
};

const B = H("brass"), id = (n) => (n.includes(":") ? n : H(n));
const sell = (n, amount, brass, stock) => ({ get: [id(n), amount], pay: [B, brass], stock });
const want = (n, amount, brass, stock) => ({ get: [B, brass], pay: [id(n), amount], stock });
const swap = (n, amount, m, cost, stock) => ({ get: [id(n), amount], pay: [id(m), cost], stock });
/** coat = which clothes the keeper wears. Every deal goes `stock` times before the shelf is empty. */
export const SHOPS = {
  // Lantern Quay
  chandler: { coat: 0, deals: [sell("timber", 50, 12, 20), sell("shale", 50, 14, 20), sell("fibre", 30, 8, 20), sell("bar", 10, 16, 15), sell("tar", 10, 14, 15), sell("brine", 20, 9, 15), swap("shale", 30, "timber", 50, 20), swap("timber", 30, "shale", 40, 20)] },
  wright: { coat: 1, deals: [sell("pipe", 1, 16, 12), sell("plate", 2, 20, 12), sell("sprocket", 1, 26, 10), sell("spring", 1, 26, 10), sell("lockwork", 1, 48, 5), sell("tarcloth", 5, 14, 15)] },
  armourer: { coat: 1, deals: [sell("gaff", 1, 18, 6), sell("rivet_pistol", 1, 95, 3), sell("deck_sweeper", 1, 110, 2), sell("rivet", 16, 14, 20), sell("scrapshot", 8, 16, 15)] },
  toolwright: { coat: 1, deals: [sell("rigging_mallet", 1, 10, 6), sell("iron_hatchet", 1, 48, 4), sell("iron_pick", 1, 48, 4), sell("signal_lock", 1, 22, 8), sell("bulkhead_door", 1, 60, 3), sell("minecraft:torch", 8, 6, 20)] },
  victualler: { coat: 0, deals: [sell("hardtack", 4, 8, 20), sell("kelp_cake", 4, 6, 20), sell("bandage", 2, 10, 15), sell("chart", 1, 5, 10)] },
  clothier: { coat: 0, deals: [sell("oilskin_hood", 1, 18, 4), sell("oilskin_coat", 1, 32, 4), sell("oilskin_trousers", 1, 24, 4), sell("oilskin_boots", 1, 16, 4), sell("mooring_post", 1, 30, 4), sell("stall", 1, 30, 6)] },
  buyer: { coat: 3, deals: [want("harbour_seal", 1, 45, 6), want("bar", 10, 6, 20), want("tar", 10, 5, 20), want("tarcloth", 8, 6, 20), want("timber", 60, 4, 20), want("shale", 60, 4, 20)] },
  gulls: { coat: 3, post: true, deals: [] },
  // the Keel
  fence: { coat: 2, deals: [sell("winch_gun", 1, 260, 2), sell("lineman_rifle", 1, 320, 1), sell("long_bolt", 12, 26, 12), sell("muffler", 1, 45, 3), sell("deep_drum", 1, 90, 2)] },
  powderman: { coat: 2, deals: [sell("flash", 16, 18, 15), sell("tar_pot", 2, 22, 8), sell("limpet", 1, 150, 3)] },
  broker: { coat: 2, deals: [want("harbour_seal", 1, 60, 3), swap("limpet", 1, "harbour_seal", 3, 2), want("spyglass_sight", 1, 28, 3), swap("lockwork", 2, "harbour_seal", 1, 4)] },
  cook: { coat: 0, deals: [want("mud_eel", 4, 10, 10), sell("hardtack", 6, 10, 10), swap("kelp_cake", 4, "mud_eel", 2, 10)] },
  // Crab Pens
  crabber: { coat: 3, deals: [{ get: ["hollow:shorecrab", 1], pay: [B, 140], stock: 3, mount: true }, sell("kelp_cake", 6, 8, 20)] },
  eeler: { coat: 3, deals: [want("mud_eel", 3, 10, 20), want("brine", 30, 5, 20), sell("fibre", 20, 5, 20)] },
  // cisterns
  keeper: { coat: 0, deals: [swap("bar", 6, "timber", 60, 6), swap("bandage", 1, "fibre", 24, 6), swap("tar", 6, "shale", 40, 6)] },
  tinker: { coat: 1, deals: [sell("sprocket", 2, 46, 4), sell("spring", 2, 46, 4), sell("spyglass_sight", 1, 85, 2), sell("steel_hatchet", 1, 190, 1), sell("chart", 1, 4, 4), want("pipe", 1, 7, 10)] },
  // the Lantern Fair
  captain: { coat: 3, deals: [swap("gale_carbine", 1, "harbour_seal", 9, 1), swap("steel_pick", 1, "harbour_seal", 3, 2), want("harbour_seal", 1, 70, 5)] },
  smuggler: { coat: 2, deals: [sell("depth_charge", 1, 520, 1), sell("limpet", 1, 130, 3), sell("flash", 24, 24, 10)] },
  relics: { coat: 1, deals: [sell("diver_helm", 1, 130, 2), sell("diver_plate", 1, 190, 2), sell("diver_greaves", 1, 160, 2), sell("diver_boots", 1, 110, 2)] },
  gunsmith: { coat: 1, deals: [sell("lineman_rifle", 1, 290, 1), sell("spyglass_sight", 1, 75, 2), sell("long_bolt", 18, 34, 10)] },
  sweets: { coat: 0, deals: [sell("hardtack", 8, 12, 20), sell("bandage", 4, 17, 10)] },
};
