// Recipes, salvage values and loot. `study` = brass it costs to learn the plan at a bench.
const H = (n) => `hollow:${n}`;

/** tier 0 can be made anywhere from the logbook */
export const RECIPES = [
  { id: "shale_hatchet", cat: "tools", tier: 0, secs: 6, need: { [H("timber")]: 15, [H("shale")]: 10 } },
  { id: "shale_pick", cat: "tools", tier: 0, secs: 6, need: { [H("timber")]: 20, [H("shale")]: 12 } },
  { id: "gaff", cat: "tools", tier: 0, secs: 8, need: { [H("timber")]: 22, [H("shale")]: 5, [H("fibre")]: 6 } },
  { id: "tarcloth", cat: "supplies", tier: 0, secs: 4, need: { [H("fibre")]: 8, [H("brine")]: 5 } },
  { id: "bandage", cat: "supplies", tier: 0, secs: 4, need: { [H("tarcloth")]: 2 } },
  { id: "bench_1", cat: "stations", tier: 0, secs: 20, need: { [H("timber")]: 70, [H("shale")]: 30, [H("brass")]: 10 } },

  { id: "iron_hatchet", cat: "tools", tier: 1, secs: 18, study: 30, need: { [H("timber")]: 18, [H("bar")]: 6, [H("sprocket")]: 1 } },
  { id: "iron_pick", cat: "tools", tier: 1, secs: 18, study: 30, need: { [H("timber")]: 22, [H("bar")]: 8, [H("pipe")]: 1 } },
  { id: "furnace", out: "minecraft:furnace", cat: "stations", tier: 1, secs: 10, need: { [H("shale")]: 40, [H("tar")]: 2 } },
  { id: "chest", out: "minecraft:chest", cat: "stations", tier: 1, secs: 6, need: { [H("timber")]: 28, [H("bar")]: 1 } },
  { id: "torch", out: "minecraft:torch", amount: 4, cat: "supplies", tier: 1, secs: 3, need: { [H("timber")]: 3, [H("tar")]: 1 } },
  { id: "bench_2", cat: "stations", tier: 1, secs: 40, need: { [H("bar")]: 22, [H("brass")]: 90, [H("sprocket")]: 3 } },

  { id: "plate", cat: "parts", tier: 2, secs: 12, need: { [H("bar")]: 4, [H("tar")]: 1 } },
  { id: "spring", cat: "parts", tier: 2, secs: 12, study: 45, need: { [H("bar")]: 4, [H("brass")]: 12 } },
  { id: "sprocket", cat: "parts", tier: 2, secs: 14, study: 45, need: { [H("bar")]: 4, [H("brass")]: 12 } },
  { id: "iron_door", out: "minecraft:iron_door", cat: "stations", tier: 2, secs: 20, need: { [H("plate")]: 4, [H("sprocket")]: 1 } },
  { id: "bench_3", cat: "stations", tier: 2, secs: 60, need: { [H("bar")]: 55, [H("brass")]: 240, [H("spring")]: 4, [H("plate")]: 6 } },

  { id: "steel_hatchet", cat: "tools", tier: 3, secs: 30, study: 110, need: { [H("bar")]: 15, [H("spring")]: 2, [H("plate")]: 2 } },
  { id: "steel_pick", cat: "tools", tier: 3, secs: 30, study: 110, need: { [H("bar")]: 18, [H("spring")]: 2, [H("plate")]: 3 } },
].map((r) => ({ out: H(r.id), amount: 1, ...r }));

export const CATEGORIES = ["tools", "supplies", "parts", "stations"];
export const recipe = (id) => RECIPES.find((r) => r.id === id);

/** What the breaker tears out of one item. Fractions are a chance for one more. */
export const SALVAGE = {
  [H("sprocket")]: { [H("brass")]: 8, [H("bar")]: 2 },
  [H("spring")]: { [H("brass")]: 8, [H("bar")]: 1.5 },
  [H("pipe")]: { [H("brass")]: 4, [H("bar")]: 2.5 },
  [H("plate")]: { [H("brass")]: 3, [H("bar")]: 3 },
  [H("tarcloth")]: { [H("fibre")]: 4 },
};
for (const r of RECIPES) {
  if (SALVAGE[r.out] || !r.out.startsWith("hollow:")) continue;
  SALVAGE[r.out] = Object.fromEntries(Object.entries(r.need).map(([id, n]) => [id, n / 2 / r.amount]));
}

/** [item, min, max, weight] */
export const LOOT = {
  drum: {
    always: [["brass", 3, 6]], rolls: [1, 2],
    pool: [["pipe", 1, 1, 14], ["sprocket", 1, 1, 9], ["spring", 1, 1, 6], ["plate", 1, 2, 12], ["tarcloth", 2, 4, 16], ["fibre", 6, 14, 14], ["bar", 1, 3, 12]],
  },
  drum_tar: {
    always: [["tar", 3, 7], ["brass", 1, 3]], rolls: [0, 1],
    pool: [["tar", 2, 4, 10], ["tarcloth", 1, 2, 6], ["pipe", 1, 1, 4]],
  },
  locker: {
    always: [["brass", 12, 24]], rolls: [2, 4],
    pool: [["sprocket", 1, 3, 16], ["spring", 1, 2, 12], ["pipe", 1, 3, 14], ["plate", 2, 4, 14], ["bandage", 1, 3, 12], ["bar", 4, 9, 12],
      ["iron_hatchet", 1, 1, 6], ["iron_pick", 1, 1, 6], ["steel_hatchet", 1, 1, 1], ["steel_pick", 1, 1, 1]],
  },
};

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
