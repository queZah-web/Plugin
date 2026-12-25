// Handing items to a shadow with one tap, and healing.
import { ItemLockMode, ItemStack } from "@minecraft/server";
import { getData, markDirty } from "../data.js";
import { prettyId } from "../vault/items.js";
import { maxMp } from "../config.js";
import { entityOf, saveActive, summonedList } from "./army.js";
import { canUseSlot, gearInfo, GEAR_SLOTS, isPlain, setGear, updateCombatMode } from "./gear.js";
import { toolKind } from "./jobs.js";
import { putTool, sheathe } from "./tools.js";
import { DIETS, FEED_MP, FOOD_MAX, healValue } from "./types.js";

const TOTEM = "minecraft:totem_of_undying";
const WEAPON = /(sword|:bow|:crossbow|:trident|:mace|spear|:kasaka_fang|:knight_killer|_dagger|_longsword)$/;
/** Potions a shadow can drink: heal = HP, share = part of max HP, effect. */
const DRINKS = {
  "sl:healing_elixir": { share: 0.5 },
  "sl:elixir_of_life": { share: 1 },
};
const POTIONS = [
  [/strong_healing/, { heal: 16 }], [/healing/, { heal: 8 }],
  [/strong_regeneration/, { effect: ["regeneration", 440, 1] }], [/long_regeneration/, { effect: ["regeneration", 1800, 0] }], [/regeneration/, { effect: ["regeneration", 900, 0] }],
  [/strong_strength/, { effect: ["strength", 1800, 1] }], [/strength/, { effect: ["strength", 3600, 0] }],
  [/strong_swiftness/, { effect: ["speed", 1800, 1] }], [/swiftness/, { effect: ["speed", 3600, 0] }],
];
function drinkOf(item) {
  if (DRINKS[item.typeId]) return DRINKS[item.typeId];
  if (item.typeId !== "minecraft:potion") return undefined;
  try {
    const id = item.getComponent("minecraft:potion").potionEffectType.id.toLowerCase();
    return POTIONS.find(([re]) => re.test(id))?.[1];
  } catch {
    return undefined;
  }
}

/** What a shadow would do with an item: "food" | "totem" | "drink" | "armor" | "tool" | "weapon" | "shield" | undefined */
export function useOf(s, item) {
  const id = item.typeId;
  if (item.lockMode !== ItemLockMode.none) return undefined;
  if (id === TOTEM) return "totem";
  if (healValue(s.type, id)) return "food";
  if (drinkOf(item)) return "drink";
  if (toolKind(id)) return "tool";
  const worn = GEAR_SLOTS.slice(0, 4).some((gs) => gs.accepts(id));
  if (worn) return "armor";
  if (WEAPON.test(id)) return "weapon";
  if (id === "minecraft:shield") return "shield";
  return undefined;
}

const bagOf = (player) => player.getComponent("minecraft:inventory").container;
function giveBack(player, item) {
  const left = bagOf(player).addItem(item);
  if (left) player.dimension.spawnItem(left, player.location);
}
function takeFrom(player, slot, n) {
  const bag = bagOf(player);
  const it = bag.getItem(slot);
  if (it.amount > n) {
    it.amount -= n;
    bag.setItem(slot, it);
  } else bag.setItem(slot, undefined);
}
export function heartsAt(e) {
  try {
    e.dimension.spawnParticle("minecraft:heart_particle", { ...e.location, y: e.location.y + 1.8 });
    e.dimension.spawnParticle("minecraft:heart_particle", { x: e.location.x + 0.4, y: e.location.y + 1.4, z: e.location.z });
  } catch {}
}

/** Puts an item in a gear slot. The old one goes back to the owner. */
function equip(player, s, e, gs, slot) {
  if (!canUseSlot(s.type, gs)) return `${s.name} can't wear or hold that.`;
  sheathe(e, s);
  const one = bagOf(player).getItem(slot).clone();
  one.amount = 1;
  const old = gearInfo(e, s, gs);
  const back = old && !old.construct ? old.item ?? new ItemStack(old.id, 1) : undefined;
  if (!setGear(e, s, gs, one)) return "This server can't put enchanted/named/damaged gear on shadows yet.";
  takeFrom(player, slot, 1);
  if (back) giveBack(player, back);
  if (gs === GEAR_SLOTS[4] && !s.work) updateCombatMode(e, s);
  return undefined;
}

/**
 * Gives the item in an inventory slot to a summoned shadow; it goes where it belongs.
 * @returns {{error?:string, text?:string}}
 */
export function give(player, s, slot) {
  const e = entityOf(player, s.id);
  if (!e) return { error: "Summon the shadow first." };
  const item = bagOf(player).getItem(slot);
  if (!item) return { error: "No item selected." };
  const name = item.nameTag ?? prettyId(item.typeId);
  const h = e.getComponent("minecraft:health");
  const hurt = h && h.currentValue < h.effectiveMax - 0.5;
  const done = (text, sound = "armor.equip_generic") => {
    markDirty(player);
    void saveActive(player, s.id);
    try {
      e.dimension.playSound(sound, e.location);
    } catch {}
    return { text };
  };
  switch (useOf(s, item)) {
    case "food": {
      if (hurt) {
        const v = healValue(s.type, item.typeId);
        const n = Math.min(item.amount, Math.ceil((h.effectiveMax - h.currentValue) / v));
        h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + v * n));
        takeFrom(player, slot, n);
        heartsAt(e);
        return done(`§a${s.name} ate ${n} ${name} §7(HP ${Math.ceil(h.currentValue)}/${Math.round(h.effectiveMax)})`, "random.eat");
      }
      if (!isPlain(item)) return { error: "Renamed / special items can't go in the pouch." };
      if (s.food && s.food.id !== item.typeId) return { error: `The food pouch already holds ${prettyId(s.food.id)}.` };
      const have = s.food?.count ?? 0;
      const n = Math.min(FOOD_MAX - have, item.amount);
      if (n <= 0) return { error: `The food pouch is full (${FOOD_MAX}).` };
      s.food = { id: item.typeId, count: have + n };
      takeFrom(player, slot, n);
      return done(`§a${s.name}: +${n} ${name} in the food pouch §7(eats when hurt)`);
    }
    case "drink": {
      const d = drinkOf(item);
      if (!d.effect && !hurt) return { error: `${s.name} is already at full health.` };
      if (d.effect) e.addEffect(d.effect[0], d.effect[1], { amplifier: d.effect[2] });
      else h.setCurrentValue(Math.min(h.effectiveMax, h.currentValue + (d.heal ?? h.effectiveMax * d.share)));
      takeFrom(player, slot, 1);
      if (item.typeId === "minecraft:potion") giveBack(player, new ItemStack("minecraft:glass_bottle", 1));
      heartsAt(e);
      return done(`§a${s.name} drank ${name}`, "random.drink");
    }
    case "totem": {
      if (!((s.totem ?? 0) > 0)) {
        s.totem = 1;
        takeFrom(player, slot, 1);
        return done(`§e${s.name} now carries a Totem of Undying`);
      }
      return { error: `${s.name} already carries a totem.` };
    }
    case "tool": {
      sheathe(e, s);
      const one = item.clone();
      one.amount = 1;
      takeFrom(player, slot, 1);
      const old = putTool(s, one);
      if (old) giveBack(player, old);
      return done(`§b${s.name} received ${name} §7(used when it works)`, "armor.equip_iron");
    }
    case "armor": {
      const err = equip(player, s, e, GEAR_SLOTS.find((gs) => gs.accepts(item.typeId)), slot);
      return err ? { error: err } : done(`§a${s.name} equipped ${name}`, "armor.equip_iron");
    }
    case "weapon":
    case "shield": {
      const err = equip(player, s, e, GEAR_SLOTS[useOf(s, item) === "shield" ? 5 : 4], slot);
      return err ? { error: err } : done(`§a${s.name} equipped ${name}`, "armor.equip_iron");
    }
    default:
      return { error: `${s.name} can't use ${name}. It eats ${DIETS[s.type].hint}.` };
  }
}

// ---------------------------------------------------------------- healing with MP
/** MP to heal a shadow to full: a small wound costs less. */
export function healCost(e) {
  const h = e?.getComponent("minecraft:health");
  if (!h) return FEED_MP;
  return Math.max(2, Math.ceil(FEED_MP * (1 - h.currentValue / h.effectiveMax)));
}

export function healWithMp(player, e) {
  const d = getData(player);
  const h = e.getComponent("minecraft:health");
  if (!h || h.currentValue >= h.effectiveMax - 0.5) return false;
  const cost = healCost(e);
  if (d.mp < cost) return false;
  d.mp -= cost;
  h.setCurrentValue(h.effectiveMax);
  heartsAt(e);
  markDirty(player);
  return true;
}

/** Heals the summoned shadows, the weakest first, until MP runs out. */
export function healAll(player) {
  const hurt = summonedList(player)
    .map(([, e]) => ({ e, h: e.getComponent("minecraft:health") }))
    .filter(({ h }) => h && h.currentValue < h.effectiveMax - 0.5)
    .sort((a, b) => a.h.currentValue / a.h.effectiveMax - b.h.currentValue / b.h.effectiveMax);
  let healed = 0;
  for (const { e } of hurt) if (healWithMp(player, e)) healed++;
  if (healed) player.playSound("random.orb", { pitch: 0.8 });
  return { hurt: hurt.length, healed };
}

/** Automatic healing (Settings): shadows below 35% HP, while the owner keeps 30% MP. */
export function autoHeal(player, e, h) {
  const d = getData(player);
  if (!d.autoHeal || h.currentValue > h.effectiveMax * 0.35 || d.mp - healCost(e) < maxMp(d.int) * 0.3) return;
  healWithMp(player, e);
}
