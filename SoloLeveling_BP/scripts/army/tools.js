// The tool belt: one axe, pickaxe, shovel and hoe per shadow. Tools are kept
// as data in the shadow's record. While it works, the right tool is in its
// hand and the weapon waits in `s.stow`; sheathe() swaps them back.
import { EnchantmentTypes, ItemStack } from "@minecraft/server";
import { gearInfo, GEAR_SLOTS, ARCHERS, canHold, setGear, shadowBow, updateCombatMode } from "./gear.js";
import { toolKind } from "./jobs.js";

const HAND = GEAR_SLOTS[4];
/** Items whose data packItem() can keep completely. */
const PACKABLE = /(sword|_axe|_pickaxe|_shovel|_hoe|:bow|:crossbow|:trident|:mace|spear|fishing_rod|:kasaka_fang|:knight_killer|_dagger|_longsword)$/;

/** ItemStack -> small JSON record. */
export function packItem(item) {
  const r = { id: item.typeId };
  if (item.nameTag) r.n = item.nameTag;
  const lore = item.getLore();
  if (lore.length) r.l = lore;
  try {
    const ench = item.getComponent("minecraft:enchantable")?.getEnchantments() ?? [];
    if (ench.length) r.e = ench.map((x) => [x.type.id, x.level]);
  } catch {}
  try {
    const dmg = item.getComponent("minecraft:durability")?.damage ?? 0;
    if (dmg) r.d = dmg;
  } catch {}
  return r;
}

export function unpackItem(r) {
  const item = new ItemStack(r.id, 1);
  if (r.n) item.nameTag = r.n;
  if (r.l) item.setLore(r.l);
  for (const [id, level] of r.e ?? []) {
    try {
      item.getComponent("minecraft:enchantable").addEnchantment({ type: EnchantmentTypes.get(id), level });
    } catch {}
  }
  if (r.d) {
    try {
      item.getComponent("minecraft:durability").damage = r.d;
    } catch {}
  }
  return item;
}

/** Puts a tool in the belt. Returns the tool it replaces, if any. */
export function putTool(s, item) {
  const kind = toolKind(item.typeId);
  const old = s.tools?.[kind];
  (s.tools ??= {})[kind] = packItem(item);
  return old && unpackItem(old);
}

export function takeTool(s, kind) {
  const r = s.tools?.[kind];
  if (!r) return undefined;
  delete s.tools[kind];
  return unpackItem(r);
}

/**
 * Takes the right tool in hand. Returns the tool the shadow works with, or
 * undefined if it has none (it then uses its own strength).
 */
export function drawTool(e, s, kind) {
  const inHand = gearInfo(e, s, HAND);
  if (s.stow === undefined && inHand && toolKind(inHand.id) === kind) return inHand.item ?? new ItemStack(inHand.id, 1);
  const rec = s.tools?.[kind];
  if (!rec) {
    sheathe(e, s);
    return undefined;
  }
  const tool = unpackItem(rec);
  if (s.shown === kind || !canHold(s.type)) return tool;
  if (s.stow === undefined) {
    // Only put the weapon away if it can be given back exactly as it was.
    if (inHand && !inHand.construct && !(inHand.item && PACKABLE.test(inHand.id))) return tool;
    s.stow = !inHand ? "none" : inHand.construct ? "bow" : packItem(inHand.item);
  }
  if (setGear(e, s, HAND, tool)) s.shown = kind;
  return tool;
}

/** Gives the shadow its own weapon back. */
export function sheathe(e, s) {
  delete s.shown;
  if (s.stow === undefined) return;
  const w = s.stow;
  const item = w === "none" ? undefined : w === "bow" ? shadowBow() : unpackItem(w);
  if (setGear(e, s, HAND, item, w === "bow")) delete s.stow;
  else if (w !== "none" && w !== "bow") {
    try {
      e.dimension.spawnItem(item, e.location); // never lose a weapon
      delete s.stow;
    } catch {}
  } else delete s.stow;
  if (ARCHERS.has(s.type) && !s.work) updateCombatMode(e, s);
}
