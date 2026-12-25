// Stalls players keep themselves. Goods live in the record, so gulls can carry them from anywhere.
import { world, system } from "@minecraft/server";
import { ActionFormData, ModalFormData } from "@minecraft/server-ui";
import { TRADE } from "./config.js";
import { ask, deny, howMany, icon, label, price } from "./trade.js";
import { count, give, guard, inventoryOf, isCreative, load, nameOf, save, stacks, t, take } from "./util.js";

const vkey = ({ x, y, z }) => `hollow:v:${x}:${y}:${z}`;
const MONEY = ["brass", "timber", "shale", "bar", "fibre", "tar", "brine", "flash", "harbour_seal"].map((n) => `hollow:${n}`);
let index;
export const stallAt = (at) => load(world, vkey(at), undefined);
export function all() {
  index ??= new Set(world.getDynamicPropertyIds().filter((k) => k.startsWith("hollow:v:")));
  return [...index].map((k) => load(world, k, undefined)).filter(Boolean);
}
export const store = (s) => { all(); index.add(vkey(s)); save(world, vkey(s), s); };
/** Takes the stall off the books and hands back everything that was in it. */
export function close(at) {
  const s = stallAt(at), goods = { ...s?.till };
  if (!s) return {};
  for (const o of s.offers) goods[o.get[0]] = (goods[o.get[0]] ?? 0) + o.stock;
  world.setDynamicProperty(vkey(at), undefined);
  all(); index.delete(vkey(at));
  return goods;
}
/** Blown open: it all lands on the ground. */
export function burst(block) {
  const at = block.center(), goods = close(block.location);
  block.setType("minecraft:air");
  for (const [id, n] of Object.entries(goods)) if (n > 0) for (const s of stacks(id, n)) block.dimension.spawnItem(s, at);
}

/** Only things that are all alike can be put up: the record keeps a number, not the item itself. */
export function sellable(player) {
  const bag = inventoryOf(player), out = new Map();
  for (let i = 0; i < bag.size; i++) {
    const s = bag.getItem(i);
    if (!s || out.has(s.typeId) || s.nameTag || s.getLore().length || s.getDynamicPropertyIds().length || s.getComponent("minecraft:durability")?.damage || s.getComponent("minecraft:enchantable")?.getEnchantments().length) continue;
    if (s.maxAmount > 1 || s.typeId.startsWith("hollow:")) out.set(s.typeId, count(bag, s.typeId));
  }
  return [...out.keys()];
}
/** Takes only clean copies, so a worn gun is never swallowed. */
function collect(player, id, amount) {
  const bag = inventoryOf(player);
  let n = 0;
  for (let i = 0; i < bag.size && n < amount; i++) {
    const s = bag.getItem(i);
    if (s?.typeId !== id || s.nameTag || s.getLore().length || s.getDynamicPropertyIds().length || s.getComponent("minecraft:durability")?.damage || s.getComponent("minecraft:enchantable")?.getEnchantments().length) continue;
    const k = Math.min(amount - n, s.amount);
    n += k;
    if (k === s.amount) bag.setItem(i); else { s.amount -= k; bag.setItem(i, s); }
  }
  return n;
}
export function offer(player, at, get, pay) {
  const s = stallAt(at);
  if (!s || s.owner !== player.id) return "hollow.stall.notyours";
  if (s.offers.length >= TRADE.offers) return "hollow.stall.full";
  if (![get[1], pay[1]].every((n) => Number.isInteger(n) && n > 0 && n <= 999)) return "hollow.stall.number";
  s.offers.push({ get, pay, stock: collect(player, get[0], TRADE.hold) });
  store(s);
  return undefined;
}
export function restock(player, at, i) {
  const s = stallAt(at), o = s?.offers[i];
  if (!o || s.owner !== player.id) return 0;
  const n = collect(player, o.get[0], TRADE.hold - o.stock);
  o.stock += n; store(s);
  return n;
}
export function withdraw(player, at, i) {
  const s = stallAt(at), o = s?.offers[i];
  if (!o || s.owner !== player.id) return;
  s.offers.splice(i, 1); store(s);
  give(player, o.get[0], o.stock);
}
export function empty(player, at) {
  const s = stallAt(at);
  if (!s || s.owner !== player.id) return;
  const till = s.till; s.till = {}; store(s);
  for (const [id, n] of Object.entries(till)) give(player, id, n);
}
/** `seen` is the offer as the buyer saw it: the owner may have changed it while the menu was open. */
export function purchase(player, at, i, times, seen, fee = 0) {
  const s = stallAt(at), o = s?.offers[i], bag = inventoryOf(player);
  if (!o || (seen && JSON.stringify([o.get, o.pay]) !== JSON.stringify([seen.get, seen.pay]))) return "hollow.stall.changed";
  if (!Number.isInteger(times) || times < 1 || o.stock < o.get[1] * times) return "hollow.trade.sold";
  const cost = o.pay[1] * times, brass = fee + (o.pay[0] === "hollow:brass" ? cost : 0);
  if (count(bag, o.pay[0]) < cost || count(bag, "hollow:brass") < brass) return "hollow.trade.poor";
  take(bag, o.pay[0], cost);
  if (fee) take(bag, "hollow:brass", fee);
  o.stock -= o.get[1] * times;
  s.till[o.pay[0]] = (s.till[o.pay[0]] ?? 0) + cost;
  store(s);
  give(player, o.get[0], o.get[1] * times);
  player.dimension.playSound("hollow.gun.chip", player.location, { pitch: 1.6, volume: 0.6 });
  world.getPlayers().find((p) => p.id === s.owner && p.id !== player.id)?.sendMessage({ rawtext: [{ text: "§6" }, t("hollow.stall.sale", o.get[1] * times, label(o.get[0]))] });
  return undefined;
}

const line = (o) => ({ rawtext: [...price(o.get), { text: `  (${Math.floor(o.stock / o.get[1])})\n§6` }, ...price(o.pay)] });
async function browse(player, at, fee = 0) {
  const s = stallAt(at);
  if (!s) return;
  const form = new ActionFormData().title({ rawtext: [{ text: `${s.name}: ` }, nameOf("hollow:stall")] }).body(s.offers.length ? (fee ? t("hollow.gulls.fee", fee) : "") : t("hollow.stall.bare"));
  for (const o of s.offers) form.button(line(o), icon(o.get[0]));
  form.button(t("hollow.ui.back"));
  const i = await ask(player, form), o = s.offers[i];
  if (!o) return;
  const n = await howMany(player, label(o.get[0]), o.pay, Math.floor(o.stock / o.get[1]));
  if (n) { const err = purchase(player, at, i, n, o, fee); if (err) deny(player, err); }
  return browse(player, at, fee);
}
async function add(player, at) {
  const goods = sellable(player);
  if (!goods.length) return deny(player, "hollow.stall.nothing");
  const r = await new ModalFormData().title(t("hollow.stall.add"))
    .dropdown(t("hollow.stall.what"), goods.map(label)).textField(t("hollow.stall.each"), "1", { defaultValue: "1" })
    .dropdown(t("hollow.stall.for"), MONEY.map(label)).textField(t("hollow.stall.cost"), "10", { defaultValue: "10" }).show(player);
  if (r.canceled || !player.isValid) return;
  const [g, n, m, c] = r.formValues, err = offer(player, at, [goods[g], Number(n)], [MONEY[m], Number(c)]);
  if (err) deny(player, err);
}
async function own(player, at) {
  const s = stallAt(at);
  if (!s) return;
  const body = [t("hollow.stall.till"), { text: "\n" }];
  for (const [id, n] of Object.entries(s.till)) body.push({ text: `  §6${n} §r` }, label(id), { text: "\n" });
  const form = new ActionFormData().title(nameOf("hollow:stall")).body({ rawtext: body }).button(t("hollow.stall.empty")).button(t("hollow.stall.add"));
  for (const o of s.offers) form.button(line(o), icon(o.get[0]));
  const i = await ask(player, form);
  if (i === undefined) return;
  if (i === 0) empty(player, at);
  else if (i === 1) await add(player, at);
  else {
    const k = await ask(player, new ActionFormData().title(label(s.offers[i - 2].get[0])).button(t("hollow.stall.refill")).button(t("hollow.stall.remove")).button(t("hollow.ui.back")));
    if (k === 0) restock(player, at, i - 2);
    if (k === 1) withdraw(player, at, i - 2);
  }
  return own(player, at);
}
/** The gull post: every stocked stall on the seabed, for a fee. */
export async function openPost(player) {
  const list = all().filter((s) => s.owner !== player.id && s.offers.some((o) => o.stock >= o.get[1])).slice(0, 40);
  const form = new ActionFormData().title(t("hollow.shop.gulls")).body(t(list.length ? "hollow.gulls.help" : "hollow.gulls.none"));
  for (const s of list) form.button({ rawtext: [{ text: `${s.name}\n§6` }, label(s.offers.find((o) => o.stock >= o.get[1]).get[0])] }, icon(s.offers[0].get[0]));
  form.button(t("hollow.ui.back"));
  const s = list[await ask(player, form)];
  if (s) return browse(player, s, TRADE.gullFee);
}

export function found(player, at) { store({ ...at, owner: player.id, name: player.name, offers: [], till: {} }); }
export const blockComponents = {
  "hollow:stall": {
    beforeOnPlayerPlace: guard("stall", (ev) => {
      const { player, block } = ev, at = block.location;
      if (!player) return;
      const no = player.dimension.id !== "minecraft:overworld" ? "hollow.err.overworld" : all().filter((s) => s.owner === player.id).length >= TRADE.stalls ? "hollow.stall.many" : undefined;
      if (no) { ev.cancel = true; system.run(() => deny(player, no)); return; }
      system.run(guard("stall", () => { if (player.isValid && player.dimension.getBlock(at)?.typeId === "hollow:stall") found(player, at); }));
    }),
    onPlayerInteract: guard("stall", ({ player, block }) => {
      const at = block.location, s = stallAt(at);
      if (!player || !s) return;
      (s.owner === player.id ? own(player, at) : browse(player, at)).catch((e) => console.error(`[hollowtide] stall: ${e}\n${e?.stack}`));
    }),
  },
};
world.beforeEvents.playerBreakBlock.subscribe(guard("stall", (ev) => {
  const { player, block } = ev;
  if (block.typeId !== "hollow:stall") return;
  const s = stallAt(block.location), at = block.location;
  ev.cancel = true;
  system.run(guard("stall", () => {
    if (!player.isValid) return;
    if (s && s.owner !== player.id && !isCreative(player)) return player.onScreenDisplay.setActionBar(t("hollow.stall.notyours"));
    const b = player.dimension.getBlock(at);
    if (b?.typeId !== "hollow:stall") return;
    const goods = close(at);
    b.setType("minecraft:air");
    give(player, "hollow:stall", 1);
    for (const [id, n] of Object.entries(goods)) if (n > 0) give(player, id, n);
  }));
}));
