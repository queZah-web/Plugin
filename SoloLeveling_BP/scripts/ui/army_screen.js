// SHADOWS tab: Army Management. Layout "sl:troops|" (index map in tools/gen_ui.py).
// Tapping a shadow card opens its Shadow Profile (ui/shadow_screen.js).
import {
  activeCount, activeLimitOf, arise, armyCapOf, callAll, corpsesNear, dismissAll, entityOf, orderAll, regenLeft, summonAll, summonedList,
} from "../army/army.js";
import { armyTargets, MODE_INFO, modeLabel, modeOf, setArmyMode } from "../army/targeting.js";
import { pickMode } from "./mode_picker.js";
import {
  ARISE_MP, GRADES, nextRankLimits, portraitOf, RANK_LIMITS,
} from "../army/types.js";
import { maxMp } from "../config.js";
import { getData } from "../data.js";
import { healAll } from "../army/give.js";
import { workMenu } from "./work_screen.js";
import { barTex, BLANK, SystemForm } from "./form.js";
import { frame } from "./frame.js";

const PER_PAGE = 8;
/** Per-player UI state shared with the Shadow Profile. */
export const armyState = new Map();

export const stateOf = (player) => {
  let st = armyState.get(player.id);
  if (!st) armyState.set(player.id, (st = { page: 0, selected: undefined, confirm: false, bagSel: -1 }));
  return st;
};

function shortName(s) {
  const n = s.name.replace(/^Shadow /, "");
  return n.length > 9 ? n.slice(0, 8) + "." : n;
}

export async function armyScreen(player) {
  const st = stateOf(player);
  const d = getData(player);
  const cap = armyCapOf(d);
  const lim = activeLimitOf(d);
  const list = [...d.shadows].sort((a, b) => b.grade - a.grade || b.level - a.level || a.name.localeCompare(b.name));
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  st.page = Math.min(st.page, pages - 1);
  const again = () => "shadows";
  const toast = (msg) => player.onScreenDisplay.setActionBar(msg);

  const form = new SystemForm("troops", "SHADOW ARMY");
  frame(form, player, "shadows");
  const act = activeCount(player);
  form.display(7, `§dARMY §f${list.length}/${cap}   §bACTIVE §f${act}/${lim}`);

  form.slot(10, "<", BLANK, () => ((st.page = (st.page - 1 + pages) % pages), again()), "« Previous Page");
  form.display(11, `PAGE ${st.page + 1}/${pages}`);
  form.slot(12, ">", BLANK, () => ((st.page = (st.page + 1) % pages), again()), "Next Page »");

  form.slot(13, "SUMMON", BLANK, async () => {
    const n = await summonAll(player);
    toast(n ? `§d${n} shadow${n > 1 ? "s" : ""} answered your call` : "§7No shadow could be summoned (MP / limit)");
    return again();
  }, "Summon all");
  form.slot(14, "CALL", BLANK, () => {
    const n = callAll(player);
    toast(n ? `§b${n} shadow${n > 1 ? "s" : ""} returned to you` : "§7No summoned shadows");
    return again();
  }, "Call Shadows (teleport to you)");
  form.slot(15, "DISMISS", BLANK, async () => {
    await dismissAll(player);
    toast("§7All shadows returned to your shadow");
    return again();
  }, "Dismiss all");

  // Right panel: army overview.
  const mmax = maxMp(d.int);
  const next = nextRankLimits(d.level);
  const cur = RANK_LIMITS.find((r) => d.level >= r.min);
  form.display(9, "§dSHADOW MONARCH'S ARMY");
  form.display(19, "", list[0] ? portraitOf(list[0].type) : BLANK);
  form.display(28, `§9MP §f${Math.floor(d.mp)}/${mmax}`, barTex("mp", d.mp, mmax));
  form.display(29, `§dARMY §f${list.length}/${cap}`, barTex("xp", list.length, cap));
  const mode = modeOf(player);
  form.body(
    [
      `§7Rank §f${cur?.rank ?? "E-Rank"}  §7Active §b${act}/${lim}`,
      next ? `§7Next §e${next.rank} §7(Lv ${next.min}): army ${next.army}, active ${next.active}` : "§6Maximum rank reached.",
      `§cAttack: §7${MODE_INFO[mode]}`,
      `§5ARISE: §7sneak + use the Gem on a kill §8(${ARISE_MP} MP)`,
      "§7Tap a shadow for its profile.",
    ].join("\n"),
  );
  form.slot(33, `ATK: §e${modeLabel(player)}`, BLANK, async () => {
    const r = await pickMode(player, { title: "Army attack priority", mode, targets: armyTargets(player) });
    if (r) {
      setArmyMode(player, r.mode, summonedList(player), r.targets);
      toast(`§cArmy attack: §f${modeLabel(player)}`);
    }
    return again();
  }, `§cAttack priority: §f${modeLabel(player)} §7(tap to change)`);

  const guarding = summonedList(player).some(([s]) => s.guard);
  form.slot(34, guarding ? "§aFOLLOW ME" : "§eSTAY HERE", BLANK, () => {
    const n = orderAll(player, guarding ? "FOLLOW" : "STAY");
    toast(n ? (guarding ? `§a${n} shadows follow you` : `§e${n} shadows guard their spot`) : "§7No summoned shadows");
    return again();
  }, guarding ? "§aOrder: Follow me (all)" : "§eOrder: Stay here (all)");

  const busy = summonedList(player).filter(([s]) => s.work).length;
  form.slot(35, busy ? `WORK: §e${busy} busy` : "WORK", BLANK, async () => ((await workMenu(player)), again()), "§bWork: gather resources");
  form.slot(36, "§aHEAL ALL", BLANK, () => {
    const { hurt, healed } = healAll(player);
    toast(!hurt ? "§7No summoned shadow is hurt" : healed ? `§a${healed}/${hurt} shadows healed` : "§9Not enough MP to heal");
    return again();
  }, "§aHeal all shadows (MP)");

  const souls = corpsesNear(player).length;
  form.slot(32, souls ? `§d§lARISE §r§f(${souls} soul${souls > 1 ? "s" : ""})` : "§7ARISE - no soul nearby", BLANK, () => {
    if (souls) arise(player);
    else toast("§7No soul to extract nearby.");
    return again();
  });

  // Cards
  const pageList = list.slice(st.page * PER_PAGE, st.page * PER_PAGE + PER_PAGE);
  for (let i = 0; i < PER_PAGE; i++) {
    const s = pageList[i];
    const idx = 20 + i;
    if (!s) {
      form.display(idx, "", BLANK);
      continue;
    }
    const g = GRADES[s.grade];
    const dot = entityOf(player, s.id) ? "§a" : regenLeft(s) > 0 ? "§c" : "§f";
    form.slot(
      idx,
      `${dot}${shortName(s)}\n${g.color}${g.rank} §7Lv${s.level}`,
      portraitOf(s.type),
      () => {
        st.selected = s.id;
        st.confirm = false;
        st.bagSel = -1;
        return "shadow";
      },
      `${g.color}[${g.rank}] §f${s.name} §7Lv${s.level}`,
    );
  }

  return form.show(player);
}
