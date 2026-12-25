// The people who keep shop, and the peace that holds around them.
import { world, system } from "@minecraft/server";
import { TRADE } from "./config.js";
import { SHOPS } from "./data.js";
import { gridOf, onTown, squaresOf, townAt } from "./sites.js";
import { openShop } from "./trade.js";
import { openPost } from "./stall.js";
import { every, guard, now, t } from "./util.js";

const TAG = "hollow_shop:";
export const shopOf = (e) => e.getTags().find((x) => x.startsWith(TAG))?.slice(TAG.length).split(":")[0];

/** Seconds the fair stays open, or minus the seconds until it opens. */
export function fairClock(at = now()) {
  const s = at % TRADE.fair.every;
  return s < TRADE.fair.open ? TRADE.fair.open - s : s - TRADE.fair.every;
}
export function tinkerAt(at = now()) {
  const stops = squaresOf("cistern");
  return stops[Math.floor(at / TRADE.tinker) % stops.length];
}
export function present(shop, s) {
  if (s.kind === "fair") return fairClock() > 0;
  if (shop !== "tinker") return true;
  const [a, b] = tinkerAt(), [gx, gz] = gridOf(s);
  return a === gx && b === gz;
}

const missed = new Map();
onTown((dim, s, spec, middle) => {
  const here = dim.getEntities({ families: ["hollow_folk"], location: { x: s.x, y: s.y + 2, z: s.z }, maxDistance: 60 });
  spec.folk.forEach((f, i) => {
    const tag = `${TAG}${f[3]}:${s.x}:${s.z}:${i}`, home = middle(f), [one, ...spare] = here.filter((e) => e.isValid && e.hasTag(tag));
    for (const e of spare) e.remove();
    const due = present(f[3], s);
    if (one) {
      missed.delete(tag);
      if (!due) return one.remove();
      if (Math.hypot(one.location.x - home.x, one.location.z - home.z) > (f[3] === "crab" ? 8 : 0.7)) one.teleport(home);
      return;
    }
    if (!due || !dim.isChunkLoaded(home)) return;
    const n = (missed.get(tag) ?? 0) + 1; // people load a moment after the ground does
    missed.set(tag, n);
    if (n < 3 && s.folk) return;
    missed.delete(tag);
    try {
      const e = dim.spawnEntity(f[3] === "crab" ? "hollow:shorecrab" : "hollow:trader", home);
      e.addTag(tag);
      if (f[3] === "crab") e.addTag("hollow_kept"); else e.setProperty("hollow:coat", SHOPS[f[3]].coat);
    } catch { /* next pass */ }
  });
  s.folk = 1;
});

const talking = new Set();
export function talk(player, trader) {
  const shop = shopOf(trader);
  if (!SHOPS[shop] || talking.has(player.id)) return;
  talking.add(player.id);
  (SHOPS[shop].post ? openPost(player) : openShop(player, shop)).catch((e) => console.error(`[hollowtide] shop: ${e}\n${e?.stack}`)).finally(() => talking.delete(player.id));
}
world.beforeEvents.playerInteractWithEntity.subscribe(guard("talk", (ev) => {
  const { player, target } = ev;
  if (target.typeId === "hollow:trader") { ev.cancel = true; system.run(() => { if (player.isValid && target.isValid) talk(player, target); }); }
  else if (target.hasTag("hollow_kept")) { ev.cancel = true; system.run(() => player.isValid && player.onScreenDisplay.setActionBar(t("hollow.trade.kept"))); }
}));
world.afterEvents.entityHitEntity.subscribe(guard("talk", ({ damagingEntity: p, hitEntity }) => { if (p.typeId === "minecraft:player" && hitEntity.isValid && hitEntity.typeId === "hollow:trader") talk(p, hitEntity); }));

/** No blood in town: not between players, and not on the crabs. */
world.beforeEvents.entityHurt.subscribe(guard("peace", (ev) => {
  const by = ev.damageSource.damagingEntity;
  if (by?.typeId !== "minecraft:player" || ev.hurtEntity.dimension.id !== "minecraft:overworld") return;
  if ((ev.hurtEntity.typeId === "minecraft:player" && ev.hurtEntity.id !== by.id && townAt(ev.hurtEntity.location)) || ev.hurtEntity.hasTag("hollow_kept")) ev.cancel = true;
}));

const inside = new Map();
let wasOpen;
every(20, "town", () => {
  const open = fairClock() > 0;
  if (wasOpen !== undefined && open !== wasOpen) world.sendMessage({ rawtext: [{ text: "§6" }, t(open ? "hollow.fair.open" : "hollow.fair.shut")] });
  wasOpen = open;
  for (const p of world.getPlayers()) {
    const s = p.dimension.id === "minecraft:overworld" ? townAt(p.location) : undefined;
    if (inside.get(p.id) !== s?.kind) {
      if (s) p.onScreenDisplay.setTitle(t(`hollow.site.${s.kind}`), { subtitle: t("hollow.town.safe"), fadeInDuration: 8, stayDuration: 40, fadeOutDuration: 12 });
      else p.onScreenDisplay.setActionBar(t("hollow.town.left"));
      if (s) inside.set(p.id, s.kind); else inside.delete(p.id);
    }
    if (!s) continue;
    const [e] = p.dimension.getEntities({ type: "hollow:trader", location: p.location, maxDistance: 4.5, closest: 1 }), shop = e && shopOf(e);
    if (shop) p.onScreenDisplay.setActionBar({ rawtext: [{ text: "§6" }, t(`hollow.shop.${shop}`)] });
  }
});
world.afterEvents.playerLeave.subscribe(({ playerId }) => { inside.delete(playerId); talking.delete(playerId); });
