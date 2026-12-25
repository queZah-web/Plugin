import { world, system } from "@minecraft/server";
import { CHIP } from "./config.js";
import { NODES, TOOL_POWER, rollLoot } from "./data.js";
import { barred } from "./claims.js";
import { emptied } from "./scatter.js";
import { between, give, guard, isCreative, inventoryOf, stacks, t, take, nameOf, wear } from "./util.js";

const rhythm = new Map(); // player id -> { tick, combo }
const LOG = /(_log|_stem|_wood|_hyphae)$/;
const GRASS = /^minecraft:(short_grass|tall_grass|fern|large_fern|deadbush|short_dry_grass|tall_dry_grass|bush|seagrass|vine)$/;

function toolOf(item) {
  const m = /^hollow:(shale|iron|steel)_(hatchet|pick)$/.exec(item?.typeId ?? "");
  return m ? { power: TOOL_POWER[m[1]], kind: m[2] } : undefined;
}

/** Steady swinging pays: every hit inside the window is worth a little more. */
function combo(player) {
  const last = rhythm.get(player.id);
  const c = last && system.currentTick - last.tick <= CHIP.comboWindow ? Math.min(last.combo + 1, CHIP.comboMax) : 0;
  rhythm.set(player.id, { tick: system.currentTick, combo: c });
  return c;
}

export function yieldFor(node, item, c) {
  const tool = toolOf(item);
  const power = !tool ? 0.35 : tool.kind === node.tool ? tool.power : 0.4;
  return Math.max(1, Math.round(node.base * power * (1 + c * CHIP.comboStep)));
}

export function chip(player, block, item) {
  const node = NODES[block.typeId];
  if (!node) return;
  const c = combo(player);
  const amount = yieldFor(node, item, c);
  give(player, node.item, amount);
  if (node.extra) give(player, node.extra[0], node.extra[1]);
  wear(player);

  const at = block.center();
  const stage = block.permutation.getState("hollow:wear");
  if (stage >= 3) {
    block.setType("minecraft:air");
    emptied(block.location);
    block.dimension.playSound(node.crack, at, { pitch: 0.7, volume: 1 });
  } else {
    block.setPermutation(block.permutation.withState("hollow:wear", stage + 1));
    block.dimension.playSound(node.hit, at, { pitch: 0.85 + c * 0.12, volume: 1 });
  }
  player.onScreenDisplay.setActionBar({ rawtext: [{ text: `§6+${amount} §f` }, nameOf(node.item), { text: c ? `  §7${"›".repeat(c)}` : "" }] });
}

export function spill(dimension, at, table) {
  for (const [id, n] of rollLoot(table)) for (const s of stacks(id, n)) dimension.spawnItem(s, at);
}

world.beforeEvents.playerBreakBlock.subscribe(guard("break", (ev) => {
  const { player, block, itemStack } = ev;
  if (isCreative(player)) return;
  if (NODES[block.typeId]) {
    ev.cancel = true;
    const { dimension, location, typeId } = block;
    system.run(guard("chip", () => {
      const live = dimension.getBlock(location);
      if (live?.typeId === typeId) chip(player, live, itemStack);
    }));
    return;
  }
  // Logs come off as timber. Sneak to keep the log whole for building.
  if (LOG.test(block.typeId) && !player.isSneaking && !barred(player, block.location)) {
    ev.cancel = true;
    const { dimension, location, typeId } = block;
    const tool = toolOf(itemStack);
    system.run(guard("log", () => {
      const live = dimension.getBlock(location);
      if (live?.typeId !== typeId) return;
      live.setType("minecraft:air");
      dimension.playSound("dig.wood", live.center());
      const n = Math.round(3 * (tool?.kind === "hatchet" ? tool.power : 0.5));
      give(player, "hollow:timber", n);
      wear(player);
      player.onScreenDisplay.setActionBar({ rawtext: [{ text: `§6+${n} §f` }, nameOf("hollow:timber")] });
    }));
  }
}));

world.afterEvents.playerBreakBlock.subscribe(guard("fibre", ({ player, brokenBlockPermutation }) => {
  if (!isCreative(player) && GRASS.test(brokenBlockPermutation.type.id)) give(player, "hollow:fibre", between(1, 3));
}));

/** Something still lives in the silt. */
world.afterEvents.playerBreakBlock.subscribe(guard("eel", ({ player, brokenBlockPermutation }) => {
  if (brokenBlockPermutation.type.id === "hollow:silt" && !isCreative(player) && Math.random() < 0.12) give(player, "hollow:mud_eel", 1);
}));

/** Dry kelp comes down whole: whatever stood on the cut falls with it. */
world.afterEvents.playerBreakBlock.subscribe(guard("kelp", ({ player, block, brokenBlockPermutation }) => {
  if (brokenBlockPermutation.type.id !== "hollow:kelp_stalk") return;
  let n = 1;
  for (let b = block.above(); b?.typeId === "hollow:kelp_stalk"; b = b.above(), n++) b.setType("minecraft:air");
  if (!isCreative(player)) { give(player, "hollow:fibre", n); give(player, "hollow:timber", Math.ceil(n / 2)); }
}));

world.afterEvents.entityDie.subscribe(guard("drops", ({ deadEntity }) => {
  const m = /^hollow:(deckhand|gunner|bosun)$/.exec(deadEntity.typeId);
  if (m) spill(deadEntity.dimension, deadEntity.location, m[1]);
}));
world.afterEvents.entitySpawn.subscribe(guard("shot", ({ entity }) => {
  if (entity.isValid && entity.typeId === "hollow:slug") entity.dimension.playSound("hollow.gun.pistol", entity.location, { pitch: 0.85, volume: 0.8 });
}));

world.afterEvents.playerLeave.subscribe(({ playerId }) => rhythm.delete(playerId));

export const components = {
  "hollow:spill": {
    onPlayerBreak: guard("spill", ({ block, dimension, player }, { params }) => {
      if (player && isCreative(player)) return;
      spill(dimension, block.center(), params.table);
    }),
  },
  "hollow:locker": {
    onPlayerInteract: guard("locker", ({ block, dimension, player }, { params }) => {
      if (params?.seal && !(player && isCreative(player))) {
        if (!player || !take(inventoryOf(player), "hollow:harbour_seal", 1)) {
          player?.onScreenDisplay.setActionBar(t("hollow.err.seal"));
          dimension.playSound("hollow.gun.dry", block.center());
          return;
        }
      }
      const table = block.typeId.slice(7);
      const at = block.center();
      block.setType("minecraft:air");
      emptied(block.location);
      dimension.playSound("open.iron_trapdoor", at, { pitch: 0.7 });
      spill(dimension, at, table);
    }),
  },
};
