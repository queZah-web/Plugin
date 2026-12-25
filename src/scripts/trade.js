// Buying and selling. A deal is { get, pay, stock }; brass is what most things cost.
import { world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { TRADE } from "./config.js";
import { SHOPS } from "./data.js";
import { count, give, inventoryOf, isCreative, load, nameOf, now, save, t, take } from "./util.js";

export const label = (id) => (id === "hollow:shorecrab" ? t("entity.hollow:shorecrab.name") : nameOf(id));
export const icon = (id) => (id.startsWith("hollow:") ? `textures/${/bench|mooring|stall/.test(id) ? "ui" : "items"}/hollow/${id.slice(7)}` : { "minecraft:torch": "textures/blocks/torch_on" }[id]);
const skey = (shop) => `hollow:t:${shop}`;
const epoch = () => Math.floor(now() / TRADE.refill);
/** How often a deal can still be made before the shelf is empty. */
function shelf(shop) {
  const s = load(world, skey(shop), undefined);
  return s?.e === epoch() ? s : { e: epoch(), sold: {} };
}
export const left = (shop, i) => SHOPS[shop].deals[i].stock - (shelf(shop).sold[i] ?? 0);

/** @returns error key, or undefined when the goods changed hands */
export function deal(player, shop, i, times) {
  const d = SHOPS[shop].deals[i], bag = inventoryOf(player), s = shelf(shop);
  if (!Number.isInteger(times) || times < 1) return "hollow.err.short";
  if (left(shop, i) < times) return "hollow.trade.sold";
  const free = isCreative(player);
  if (!free && count(bag, d.pay[0]) < d.pay[1] * times) return "hollow.trade.poor";
  if (!free) take(bag, d.pay[0], d.pay[1] * times);
  s.sold[i] = (s.sold[i] ?? 0) + times;
  save(world, skey(shop), s);
  if (d.mount) for (let n = 0; n < times; n++) player.dimension.spawnEntity(d.get[0], player.location);
  else give(player, d.get[0], d.get[1] * times);
  player.dimension.playSound("hollow.gun.chip", player.location, { pitch: 1.6, volume: 0.6 });
  return undefined;
}

export const price = ([id, n]) => [{ text: `${n} ` }, label(id)];
export const ask = async (player, form) => { const r = await form.show(player); return r.canceled || !player.isValid ? undefined : r.selection; };
export const deny = (player, key) => { player.sendMessage({ rawtext: [{ text: "§c" }, t(key)] }); player.playSound("note.bass", { pitch: 0.7 }); };

/** Shared by shops and stalls: how many times? */
export async function howMany(player, title, pay, most) {
  const has = isCreative(player) ? most : Math.min(most, Math.floor(count(inventoryOf(player), pay[0]) / pay[1]));
  if (has < 1) { deny(player, most < 1 ? "hollow.trade.sold" : "hollow.trade.poor"); return undefined; }
  const steps = [...new Set([1, 5, 10, has].filter((n) => n <= has))].sort((a, b) => a - b);
  if (steps.length === 1) return steps[0];
  const form = new ActionFormData().title(title);
  for (const n of steps) form.button({ rawtext: [{ text: `x${n}   ` }, ...price([pay[0], pay[1] * n])] });
  form.button(t("hollow.ui.back"));
  return steps[await ask(player, form)];
}

export async function openShop(player, shop) {
  const { deals } = SHOPS[shop], title = t(`hollow.shop.${shop}`);
  const form = new ActionFormData().title(title).body({ rawtext: [t("hollow.trade.purse"), { text: ` §6${count(inventoryOf(player), "hollow:brass")}` }] });
  deals.forEach((d, i) => {
    const n = left(shop, i);
    form.button({ rawtext: [{ text: n ? "" : "§8" }, ...price(d.get), { text: `  (${n})\n${n ? "§6" : "§8"}` }, ...price(d.pay)] }, icon(d.get[0] === "hollow:brass" ? d.pay[0] : d.get[0]));
  });
  const i = await ask(player, form);
  if (i === undefined || !deals[i]) return;
  const n = await howMany(player, title, deals[i].pay, left(shop, i));
  if (n) { const err = deal(player, shop, i, n); if (err) deny(player, err); }
  return openShop(player, shop);
}
