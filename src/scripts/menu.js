import { system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { CATEGORIES, FITTINGS, GUNS, RECIPES, recipe } from "./data.js";
import { affordable, cancel, knows, queueOf, start, study } from "./craft.js";
import { fitsOf, toggleFit, GUN_SLOTS } from "./arms.js";
import { count, guard, inventoryOf, nameOf, t } from "./util.js";

const icon = (r) => (r.out.startsWith("hollow:")
  ? `textures/${/bench|mooring|stall/.test(r.out) ? "ui/hollow" : "items/hollow"}/${r.out.slice(7)}`
  : { furnace: "textures/blocks/furnace_front_off", chest: "textures/blocks/chest_front", torch: "textures/blocks/torch_on" }[r.id]);
const line = (...parts) => ({ rawtext: parts.map((p) => (typeof p === "string" ? { text: p } : p)) });

async function show(player, form) {
  const res = await form.show(player);
  return res.canceled || !player.isValid ? undefined : res.selection;
}
function refuse(player, key) {
  if (!key) return;
  player.sendMessage(line("§c", t(key)));
  player.playSound("note.bass", { pitch: 0.7 });
}

async function detail(player, r, tier) {
  const bag = inventoryOf(player), known = knows(player, r), max = affordable(player, r);
  const body = Object.entries(r.need).flatMap(([id, n]) => {
    const have = count(bag, id);
    return [{ text: have >= n ? "§a■ §f" : "§c■ §f" }, nameOf(id), { text: `  §7${have} / ${n}\n` }];
  });
  body.push({ text: "\n" }, t("hollow.ui.time", r.secs), { text: "\n" });
  if (!known) body.push({ text: "\n§6" }, t("hollow.ui.study_help", r.study));
  const form = new ActionFormData().title(nameOf(r.out)).body({ rawtext: body });
  const acts = [];
  const add = (label, fn) => { form.button(label); acts.push(fn); };
  if (known) for (const n of [...new Set([1, 5, Math.min(max, 20)])].filter((v) => v > 0 && (v === 1 || v <= max)).sort((a, b) => a - b)) {
    add(t("hollow.ui.make", n * r.amount), () => refuse(player, start(player, r.id, n, tier)));
  } else add(t("hollow.ui.study", r.study), () => {
    const err = study(player, r.id, tier);
    if (err) return refuse(player, err);
    player.playSound("random.levelup", { pitch: 1.3 });
    player.sendMessage(line("§6", t("hollow.msg.learned"), " §f", nameOf(r.out)));
  });
  add(t("hollow.ui.back"), () => {});
  const pick = await show(player, form);
  if (pick === undefined) return;
  acts[pick]();
  return list(player, r.cat, tier);
}

async function list(player, cat, tier) {
  const rows = RECIPES.filter((r) => r.cat === cat && r.tier <= tier);
  const form = new ActionFormData().title(t(`hollow.cat.${cat}`));
  for (const r of rows) {
    const known = knows(player, r), max = affordable(player, r);
    form.button(line(nameOf(r.out), "\n", known ? (max > 0 ? line("§2", t("hollow.ui.can", max)) : line("§8", t("hollow.ui.lacking"))) : line("§6", t("hollow.ui.unknown"))), icon(r));
  }
  form.button(t("hollow.ui.back"));
  const pick = await show(player, form);
  if (pick === undefined) return;
  return pick < rows.length ? detail(player, rows[pick], tier) : openBench(player, tier);
}

async function queue(player, tier) {
  const q = queueOf(player);
  const form = new ActionFormData().title(t("hollow.ui.queue")).body(t(q.length ? "hollow.ui.queue_help" : "hollow.ui.queue_empty"));
  for (const [id, n] of q) form.button(line(nameOf(recipe(id).out), ` ×${n}`), icon(recipe(id)));
  form.button(t("hollow.ui.back"));
  const pick = await show(player, form);
  if (pick === undefined) return;
  // the front job may have finished while the menu was open
  if (pick < q.length) {
    const live = queueOf(player).findIndex((j) => j[0] === q[pick][0]);
    if (live >= 0) cancel(player, live);
    return queue(player, tier);
  }
  return openBench(player, tier);
}

async function gunsmith(player, tier) {
  const gun = inventoryOf(player).getItem(player.selectedSlotIndex);
  if (!gun || !GUNS[gun.typeId]) { refuse(player, "hollow.err.nogun"); return; }
  const on = fitsOf(gun), ids = Object.keys(FITTINGS);
  const form = new ActionFormData().title(nameOf(gun.typeId)).body(t("hollow.ui.smith_help", on.length, GUN_SLOTS));
  for (const id of ids) {
    const have = count(inventoryOf(player), id);
    const state = on.includes(id) ? ["§2", "hollow.ui.fitted"] : have ? ["§0", "hollow.ui.fit"] : ["§8", "hollow.ui.lacking"];
    form.button(line(nameOf(id), "\n", state[0], t(state[1])), `textures/items/hollow/${id.slice(7)}`);
  }
  form.button(t("hollow.ui.back"));
  const pick = await show(player, form);
  if (pick === undefined) return;
  if (pick === ids.length) return openBench(player, tier);
  refuse(player, toggleFit(player, ids[pick]));
  return gunsmith(player, tier);
}

export async function openBench(player, tier) {
  const cats = CATEGORIES.filter((c) => RECIPES.some((r) => r.cat === c && r.tier <= tier));
  const form = new ActionFormData().title(tier ? nameOf(`hollow:bench_${tier}`) : nameOf("hollow:logbook"));
  for (const c of cats) form.button(t(`hollow.cat.${c}`), `textures/items/hollow/${{ tools: "iron_pick", building: "rigging_mallet", arms: "rivet_pistol", ammo: "rivet", charges: "limpet", armour: "diver_helm", supplies: "bandage", parts: "sprocket", stations: "timber" }[c]}`);
  form.button(t("hollow.ui.queue"), "textures/items/hollow/spring");
  form.button(t("hollow.ui.guide"), "textures/items/hollow/logbook");
  if (tier) form.button(t("hollow.ui.smith"), "textures/items/hollow/lockwork");
  const pick = await show(player, form);
  if (pick === undefined) return;
  if (pick === cats.length + 2) return gunsmith(player, tier);
  if (pick < cats.length) return list(player, cats[pick], tier);
  if (pick === cats.length) return queue(player, tier);
  await show(player, new ActionFormData().title(t("hollow.ui.guide")).body(t("hollow.guide")).button(t("hollow.ui.back")));
  return openBench(player, tier);
}

const open = (player, tier) => system.run(() => openBench(player, tier).catch(guard("menu", (e) => { throw e; })));

export const blockComponents = {
  "hollow:bench": { onPlayerInteract: guard("bench", ({ player }, { params }) => player && open(player, params.tier)) },
};
export const itemComponents = {
  "hollow:logbook": { onUse: guard("logbook", ({ source }) => open(source, 0)) },
};
