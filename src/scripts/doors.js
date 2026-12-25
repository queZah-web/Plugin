// Two-block doors and the signal lock: a code of four flags instead of numbers.
import { world, system, BlockPermutation, EntityDamageCause } from "@minecraft/server";
import { ModalFormData, ActionFormData } from "@minecraft/server-ui";
import { barred, claimAt, isCrew } from "./claims.js";
import { count, give, guard, inventoryOf, isCreative, load, nameOf, save, t, take } from "./util.js";
import { facing } from "./hull.js";
import { SOFT } from "./scatter.js";

const FLAGS = ["anchor", "gull", "wave", "sun", "bell", "star"];
const LOCK = "hollow:signal_lock";
const DOOR = /^hollow:door_(timber|bulkhead)$/;
const lkey = ({ x, y, z }) => `hollow:l:${x}:${y}:${z}`;
const jammed = new Map(); // player id -> tick they may try again

export const isDoor = (b) => DOOR.test(b?.typeId ?? "");
/** The lower half, whichever was touched. */
export const foot = (b) => (b.permutation.getState("hollow:upper") ? b.below() : b);
export const lockOf = (b) => load(world, lkey(foot(b).location), undefined);

export function hang(player, kind, at) {
  const dim = player.dimension, lo = dim.getBlock(at), hi = lo?.above();
  if (!lo || !hi || !SOFT.test(lo.typeId) || !SOFT.test(hi.typeId) || SOFT.test(lo.below()?.typeId ?? "minecraft:air")) return "hollow.err.doorspace";
  if (barred(player, at)) return "hollow.claim.barred";
  const dir = facing(player);
  [lo, hi].forEach((b, i) => b.setPermutation(BlockPermutation.resolve(`hollow:door_${kind}`, { "hollow:upper": i === 1, "hollow:open": false, "minecraft:cardinal_direction": dir })));
  dim.playSound("dig.wood", at, { pitch: 0.8 });
  return undefined;
}

export function toggle(block) {
  const lo = foot(block), open = !lo.permutation.getState("hollow:open");
  for (const b of [lo, lo.above()]) if (isDoor(b)) b.setPermutation(b.permutation.withState("hollow:open", open));
  const metal = lo.typeId.endsWith("bulkhead");
  lo.dimension.playSound(`${open ? "open" : "close"}.${metal ? "iron" : "wooden"}_door`, lo.center(), { pitch: metal ? 0.7 : 0.9 });
  return open;
}

export const mayPass = (player, lock) => !lock || lock.owner === player.id || lock.known.includes(player.id);

export function fitLock(player, block, code) {
  if (lockOf(block)) return "hollow.err.locked";
  if (barred(player, block.location)) return "hollow.claim.barred";
  if (!isCreative(player) && !take(inventoryOf(player), LOCK, 1)) return "hollow.err.short";
  save(world, lkey(foot(block).location), { owner: player.id, code, known: [] });
  return undefined;
}

/** @returns true when the flags were right */
export function tryCode(player, block, code) {
  const lock = lockOf(block);
  if (!lock || (jammed.get(player.id) ?? 0) > system.currentTick) return false;
  if (code.join() === lock.code.join()) {
    if (!lock.known.includes(player.id)) { lock.known.push(player.id); save(world, lkey(foot(block).location), lock); }
    return true;
  }
  jammed.set(player.id, system.currentTick + 60);
  block.dimension.playSound("block.bell.hit", block.center(), { volume: 2 });
  if (!isCreative(player)) player.applyDamage(2, { cause: EntityDamageCause.contact });
  return false;
}

async function askCode(player, title) {
  const names = FLAGS.map((f) => t(`hollow.flag.${f}`)), form = new ModalFormData().title(t(title));
  for (let i = 1; i <= 4; i++) form.dropdown(t("hollow.lock.flag", i), names);
  const res = await form.show(player);
  return res.canceled || !player.isValid ? undefined : res.formValues.map(Number);
}

const say = (player, key) => { if (key) player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§c" }, t(key)] }); };

async function useDoor(player, block) {
  const at = block.location, dim = block.dimension, lock = lockOf(block);
  const live = () => { const b = dim.getBlock(at); return isDoor(b) ? b : undefined; };
  const holding = inventoryOf(player).getItem(player.selectedSlotIndex)?.typeId;
  if (!lock && holding === LOCK) {
    const code = await askCode(player, "hollow.lock.set");
    if (code && live()) { const err = fitLock(player, live(), code); say(player, err); if (!err) dim.playSound("hollow.gun.close", at); }
    return;
  }
  if (!mayPass(player, lock)) {
    const code = await askCode(player, "hollow.lock.enter");
    if (!code || !live()) return;
    if (tryCode(player, live(), code)) toggle(live()); else say(player, "hollow.lock.wrong");
    return;
  }
  if (lock?.owner === player.id && player.isSneaking) {
    const form = new ActionFormData().title(nameOf(LOCK)).button(t("hollow.lock.change")).button(t("hollow.lock.remove")).button(t("hollow.ui.back"));
    const res = await form.show(player);
    if (res.canceled || !live() || lockOf(live())?.owner !== player.id) return;
    if (res.selection === 0) {
      const code = await askCode(player, "hollow.lock.set");
      if (code && live()) save(world, lkey(foot(live()).location), { owner: player.id, code, known: [] });
    } else if (res.selection === 1) { world.setDynamicProperty(lkey(foot(live()).location), undefined); give(player, LOCK, 1); }
    return;
  }
  toggle(block);
}

/** Clears the other half, the lock record, and hands back what came off. */
export function unhang(dim, at, perm, player) {
  const upper = perm.getState("hollow:upper"), lo = { x: at.x, y: at.y - (upper ? 1 : 0), z: at.z };
  for (const y of [lo.y, lo.y + 1]) { const b = dim.getBlock({ ...lo, y }); if (isDoor(b)) b.setType("minecraft:air"); }
  const locked = !!load(world, lkey(lo), undefined);
  world.setDynamicProperty(lkey(lo), undefined);
  world.setDynamicProperty(`hollow:h:${lo.x}:${lo.y}:${lo.z}`, undefined);
  if (!player || isCreative(player)) return;
  give(player, `hollow:${DOOR.exec(perm.type.id)[1]}_door`, 1);
  if (locked) give(player, LOCK, 1);
}

export const blockComponents = {
  "hollow:door": {
    onPlayerInteract: guard("door", ({ block, player }) => { if (player) useDoor(player, block).catch((e) => console.error(`[hollowtide] door: ${e}`)); }),
    onPlayerBreak: guard("unhang", ({ block, dimension, brokenBlockPermutation, player }) => unhang(dimension, block.location, brokenBlockPermutation, player)),
  },
};
const OFF = { Up: [0, 1, 0], Down: [0, -1, 0], North: [0, 0, -1], South: [0, 0, 1], West: [-1, 0, 0], East: [1, 0, 0] };
export const itemComponents = {
  "hollow:hang": {
    onUseOn: guard("hang", ({ source, block, blockFace, itemStack }) => {
      if (isDoor(block)) return;
      const [x, y, z] = SOFT.test(block.typeId) ? [0, 0, 0] : OFF[blockFace], b = block.location;
      const err = hang(source, itemStack.typeId.slice(7, -5), { x: b.x + x, y: b.y + y, z: b.z + z });
      if (err) return say(source, err);
      if (!isCreative(source) && count(inventoryOf(source), itemStack.typeId)) take(inventoryOf(source), itemStack.typeId, 1);
    }),
  },
};

// A lock outside any claim still means something: only its owner or the crew may take the door down.
world.beforeEvents.playerBreakBlock.subscribe(guard("doorbreak", (ev) => {
  if (ev.cancel || isCreative(ev.player) || !isDoor(ev.block)) return;
  const lock = lockOf(ev.block), c = claimAt(ev.block.location);
  if (mayPass(ev.player, lock) || (c && isCrew(c, ev.player))) return;
  ev.cancel = true;
}));
world.afterEvents.playerLeave.subscribe(({ playerId }) => jammed.delete(playerId));
