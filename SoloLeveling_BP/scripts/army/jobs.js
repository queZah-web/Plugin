// What working shadows can gather: block lists, tools, tiers. Data only.

/** id -> label, icon (item id), tool, text */
export const JOBS = {
  WOOD: { label: "WOOD", icon: "minecraft:iron_axe", tool: "axe", desc: "Fells whole trees and replants" },
  ORE: { label: "ORES", icon: "minecraft:iron_pickaxe", tool: "pickaxe", desc: "Finds ores and tunnels to them" },
  STONE: { label: "STONE", icon: "minecraft:cobblestone", tool: "pickaxe", desc: "Mines stone around the spot" },
  DIG: { label: "DIG", icon: "minecraft:iron_shovel", tool: "shovel", desc: "Sand, gravel, clay and dirt" },
  FARM: { label: "FARM", icon: "minecraft:wheat", tool: "hoe", desc: "Harvests ripe crops and replants" },
  LOOT: { label: "LOOT", icon: "minecraft:chest", tool: undefined, desc: "Picks up items around you" },
  TARGET: { label: "THIS BLOCK", icon: "minecraft:grass_block", tool: "pickaxe", desc: "Only the block you look at" },
};
/** These jobs wait for more work instead of ending. */
export const ENDLESS = new Set(["FARM", "LOOT"]);

export const WORK_RADIUS = 16;
/** The owner may go this far before the workers come back. */
export const LEASH = 44;

const mc = (list) => list.map((x) => "minecraft:" + x);
const WOODS = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak", "mangrove", "cherry", "pale_oak"];
const LOGS = mc([...WOODS.map((w) => `${w}_log`), "crimson_stem", "warped_stem"]);
const ORE_NAMES = ["coal", "copper", "iron", "gold", "lapis", "redstone", "diamond", "emerald"];
const ORES = mc([
  ...ORE_NAMES.flatMap((o) => [`${o}_ore`, `deepslate_${o}_ore`]), "lit_redstone_ore", "lit_deepslate_redstone_ore",
  "quartz_ore", "nether_gold_ore", "ancient_debris",
]);
const STONES = mc(["stone", "deepslate", "granite", "diorite", "andesite", "tuff", "calcite", "netherrack", "blackstone", "basalt", "sandstone", "end_stone"]);
const DIRTS = mc(["sand", "red_sand", "gravel", "clay", "dirt", "grass_block", "coarse_dirt", "podzol", "mud", "soul_sand", "soul_soil"]);

/** Search box around the work spot: block types and height range. */
export const SEARCH = {
  WOOD: { types: LOGS, down: 6, up: 14, limit: 500 },
  ORE: { types: ORES, down: 14, up: 14, limit: 300 },
  STONE: { types: STONES, down: 3, up: 8, limit: 400 },
  DIG: { types: DIRTS, down: 3, up: 6, limit: 400 },
  FARM: { types: mc(["wheat", "carrots", "potatoes", "beetroot", "nether_wart", "reeds", "sweet_berry_bush", "cocoa", "melon_block", "pumpkin"]), down: 5, up: 6, limit: 400 },
  TARGET: { types: [], down: 8, up: 12, limit: 400 },
};

/** Crops: ripe state, value after the harvest, seed used to replant. */
export const CROPS = {
  "minecraft:wheat": { state: "growth", ripe: 7, reset: 0, seed: "minecraft:wheat_seeds" },
  "minecraft:carrots": { state: "growth", ripe: 7, reset: 0, seed: "minecraft:carrot" },
  "minecraft:potatoes": { state: "growth", ripe: 7, reset: 0, seed: "minecraft:potato" },
  "minecraft:beetroot": { state: "growth", ripe: 7, reset: 0, seed: "minecraft:beetroot_seeds" },
  "minecraft:nether_wart": { state: "age", ripe: 3, reset: 0, seed: "minecraft:nether_wart" },
  "minecraft:cocoa": { state: "age", ripe: 2, reset: 0, seed: "minecraft:cocoa_beans" },
  "minecraft:sweet_berry_bush": { state: "growth", ripe: 3, reset: 1 },
};

const LOG = /_(log|stem)$/;
export const isLog = (id) => LOG.test(id) && !id.includes("stripped") && !/(melon|pumpkin)_stem$/.test(id);
export const isLeaf = (id) => /leaves(_flowered)?$|wart_block$|shroomlight$/.test(id);
export const saplingOf = (log) => {
  const w = log.replace("minecraft:", "").replace(/_log$/, "");
  return ["oak", "spruce", "birch", "jungle", "acacia", "cherry"].includes(w) ? `minecraft:${w}_sapling` : undefined;
};
export const isSoil = (id) => /:(dirt|grass_block|podzol|coarse_dirt|moss_block|mycelium)$/.test(id);

/** Blocks a player placed: natural blocks touching them are left alone. */
export const BUILT = /planks|brick|glass|_door|trapdoor|fence|stairs|slab|chest|barrel|furnace|smoker|crafting_table|_bed$|:bed$|wool|concrete|terracotta$|lantern|torch|lamp|ladder|rail|sign|bookshelf|anvil|hopper|piston|observer|repeater|comparator|redstone_wire|scaffolding|carpet|campfire|smithing|loom|stonecutter|grindstone|enchanting|beacon|shulker|polished|chiseled|cut_|smooth_|stripped|spawner|portal|frame|sl:/;
/** What a tunnel may go through. */
export const NATURAL = new Set([...STONES, ...DIRTS, ...ORES, ...mc(["dripstone_block", "smooth_basalt", "magma", "moss_block", "rooted_dirt", "mycelium", "snow", "ice", "packed_ice", "amethyst_block"])]);
/** Never broken, even when the player points at them. */
export const FORBIDDEN = /bedrock|barrier|command|structure|portal|spawner|vault|chest|barrel|shulker|hopper|furnace|smoker|dispenser|dropper|crafter|jukebox|lectern|brewing|beacon|bookshelf|reinforced|sign|_bed$|:bed$|jigsaw|light_block|sl:|water|lava|:air$/;
/** Blocks a shadow can stand in. */
export const PASS = /:(air|cave_air|light_block.*|short_grass|tall_grass|tallgrass|fern|large_fern|short_dry_grass|tall_dry_grass|leaf_litter|bush|firefly_bush|wildflowers|pink_petals|deadbush|snow_layer|vine|.*_vines.*|glow_lichen|.*torch|.*_sapling|sapling|.*tulip|dandelion|poppy|blue_orchid|allium|azure_bluet|oxeye_daisy|cornflower|lily_of_the_valley|wither_rose|torchflower|yellow_flower|red_flower|sunflower|lilac|rose_bush|peony|double_plant|brown_mushroom|red_mushroom|crimson_fungus|warped_fungus|crimson_roots|warped_roots|nether_sprouts|hanging_roots|wheat|carrots|potatoes|beetroot|nether_wart|melon_stem|pumpkin_stem|reeds|sweet_berry_bush|.*carpet|rail|.*_rail|.*pressure_plate|.*button|redstone_wire|web|structure_void)$/;

/** Tool tiers: 0 wood/gold, 1 stone, 2 iron, 3 diamond, 4 netherite. */
export const TIER_NAMES = ["wooden", "stone", "iron", "diamond", "netherite"];
export const tierOf = (id) => (/:golden_/.test(id) ? 0 : /:copper_/.test(id) ? 1 : TIER_NAMES.findIndex((t) => id.includes(`:${t}_`)));
/** A shadow without a tool works with its own claws or blade. */
export const naturalTier = (grade) => [1, 1, 2, 2, 3, 3, 3][grade] ?? 1;
export const tierNeeded = (id) =>
  /ancient_debris|obsidian/.test(id) ? 3 : /(gold|redstone|diamond|emerald)_ore$/.test(id) && !id.includes("nether_gold") ? 2 : /(iron|copper|lapis)_ore$/.test(id) ? 1 : 0;

/** Tool kind of an item id, or undefined. */
export const toolKind = (id) => (/_pickaxe$/.test(id) ? "pickaxe" : /_axe$/.test(id) ? "axe" : /_shovel$/.test(id) ? "shovel" : /_hoe$/.test(id) ? "hoe" : undefined);
/** Best tool for a block. */
export const toolFor = (id) =>
  isLog(id) || /planks|wood|melon|pumpkin/.test(id) ? "axe" : DIRTS.includes(id) || /snow|dirt|path|powder/.test(id) ? "shovel" : CROPS[id] || /leaves|wart_block|sculk|hay/.test(id) ? "hoe" : "pickaxe";

/** Work time in ticks with bare hands (before speed bonuses). */
export const hardness = (id) => (isLog(id) ? 50 : /obsidian/.test(id) ? 220 : /ancient_debris/.test(id) ? 140 : /_ore$/.test(id) ? 64 : /deepslate/.test(id) ? 52 : DIRTS.includes(id) ? 18 : CROPS[id] || /reeds/.test(id) ? 12 : /netherrack/.test(id) ? 16 : 36);

/** Sound family and dust color. */
export const feel = (id) =>
  isLog(id) || /planks|wood|melon|pumpkin/.test(id) ? ["wood", 0x9c7646] : /sand$/.test(id) ? ["sand", 0xdcd0a0] : /gravel|clay/.test(id) ? ["gravel", 0x8b8685]
    : DIRTS.includes(id) || CROPS[id] || /reeds|leaves/.test(id) ? ["grass", 0x6f8f45] : /netherrack|nether_/.test(id) ? ["stone", 0x7a3636] : /deepslate/.test(id) ? ["stone", 0x4c4c52] : ["stone", 0x8a8a8a];
