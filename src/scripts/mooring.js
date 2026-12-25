// The mooring post itself: placing it, its menu, taking it down.
import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { CLAIM } from "./config.js";
import { barred, dropPost, dues, found, isCrew, paid, pay, postAt, refusal, reweigh, store, survey } from "./claims.js";
import { landmarkNear } from "./sites.js";
import { NODES } from "./data.js";
import { guard, isCreative, nameOf, now, t } from "./util.js";

const show = async (player, form) => { const r = await form.show(player); return r.canceled || !player.isValid ? undefined : r.selection; };
const hours = (c) => Math.max(0, Math.round(((Math.max(c.until, c.grace) - now()) / 3600) * 10) / 10);
const fail = (player, key) => { if (key) { player.sendMessage({ rawtext: [{ text: "§c" }, t(key)] }); player.playSound("note.bass", { pitch: 0.7 }); } };

async function crewMenu(player, at) {
  const c = postAt(at), ids = Object.keys(c?.crew ?? {});
  if (!c || c.owner !== player.id) return;
  const form = new ActionFormData().title(t("hollow.claim.crew")).body(t(ids.length ? "hollow.claim.crew_help" : "hollow.claim.crew_none"));
  for (const id of ids) form.button(c.crew[id]);
  form.button(t("hollow.ui.back"));
  const pick = await show(player, form), live = postAt(at);
  if (pick === undefined || !live || live.owner !== player.id) return;
  if (pick < ids.length) { delete live.crew[ids[pick]]; store(live); return crewMenu(player, at); }
  return menu(player, at);
}

async function watchLog(player, at) {
  const log = postAt(at)?.log ?? [], body = [];
  for (const [when, what, lost] of log) body.push({ text: "§6" }, t("hollow.raid.ago", Math.max(1, Math.round((now() - when) / 60))), { text: "§r  " }, nameOf(`hollow:${what}`), { text: "  " }, t("hollow.raid.lost", lost), { text: "\n" });
  const form = new ActionFormData().title(t("hollow.raid.log")).body(body.length ? { rawtext: body } : t("hollow.raid.quiet")).button(t("hollow.ui.back"));
  if ((await show(player, form)) !== undefined) return menu(player, at);
}

async function menu(player, at) {
  const c = postAt(at);
  if (!c) return;
  const acts = [], form = new ActionFormData().title(nameOf("hollow:mooring_post"));
  const add = (label, fn) => { form.button(label); acts.push(fn); };
  if (!isCrew(c, player)) {
    form.body(t("hollow.claim.of", c.name));
    if (c.open) add(t("hollow.claim.join"), (l) => { if (!l.open) return; l.crew[player.id] = player.name; store(l); });
    if (!paid(c)) add(t("hollow.claim.seize"), (l) => {
      if (paid(l)) return;
      Object.assign(l, { owner: player.id, name: player.name, crew: {}, open: false }); store(l);
    });
    add(t("hollow.ui.back"), () => {});
  } else {
    const tiers = survey(c);
    if (tiers) reweigh(c, tiers);
    const body = [t("hollow.claim.of", c.name), { text: paid(c) ? "\n§a" : "\n§c" }, t(paid(c) ? "hollow.claim.holds" : "hollow.claim.lapsed", hours(c)), { text: "§r\n\n" }, t("hollow.claim.dues"), { text: "\n" }];
    if (tiers) for (const [id, n] of Object.entries(dues(tiers))) body.push({ text: `  §6${n} §r` }, nameOf(id), { text: "\n" });
    else body.push(t("hollow.err.unloaded"));
    form.body({ rawtext: body });
    for (const d of [1, 3]) add(t("hollow.claim.pay", d), (l) => {
      const err = pay(player, l, d);
      if (err) return fail(player, err);
      player.playSound("random.anvil_use", { pitch: 1.4, volume: 0.5 });
      return menu(player, at);
    });
    add(t("hollow.raid.log"), () => watchLog(player, at));
    if (c.owner === player.id) {
      add(t(c.open ? "hollow.claim.close" : "hollow.claim.open"), (l) => { l.open = !l.open; store(l); return menu(player, at); });
      add(t("hollow.claim.crew"), () => crewMenu(player, at));
    } else add(t("hollow.claim.leave"), (l) => { delete l.crew[player.id]; store(l); });
    add(t("hollow.ui.back"), () => {});
  }
  const pick = await show(player, form), live = postAt(at);
  if (pick !== undefined && live) return acts[pick](live);
}

export const blockComponents = {
  "hollow:mooring": {
    beforeOnPlayerPlace: guard("moor", (ev) => {
      const { player, block } = ev;
      if (!player) return;
      const at = block.location, no = refusal(player, at) ?? (landmarkNear(at, CLAIM.radius + 24) ? "hollow.err.wreck" : undefined);
      if (no) { ev.cancel = true; system.run(() => fail(player, no)); return; }
      system.run(guard("found", () => {
        if (player.dimension.getBlock(at)?.typeId !== "hollow:mooring_post") return;
        found(player, at);
        player.sendMessage({ rawtext: [{ text: "§6" }, t("hollow.claim.founded", CLAIM.radius * 2 + 1)] });
        player.playSound("block.bell.hit", { pitch: 0.8 });
      }));
    }),
    onPlayerInteract: guard("mooring", ({ player, block }) => { if (player) menu(player, block.location).catch((e) => console.error(`[hollowtide] mooring: ${e}`)); }),
    onPlayerBreak: guard("unmoor", ({ player, block }) => dropPost(player, block)),
  },
};

// Strangers may still gather on claimed ground: outcrops, drums, wild grass. Nothing else.
const WILD = /^hollow:(drum|drum_tar)$|^minecraft:(short_grass|tall_grass|fern|large_fern|deadbush|bush|short_dry_grass|tall_dry_grass|\w+_leaves)$/;
export function keepOut(ev) {
  const { player, block } = ev;
  if (isCreative(player) || NODES[block.typeId] || WILD.test(block.typeId) || !barred(player, block.location)) return false;
  ev.cancel = true;
  system.run(() => player.isValid && player.onScreenDisplay.setActionBar(t("hollow.claim.barred")));
  return true;
}
world.beforeEvents.playerBreakBlock.subscribe(guard("keepout", keepOut));
