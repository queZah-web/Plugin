// Common System frame: 0 close, 1..5 tabs, 6 header (name / level / xp).
import { MAX_LEVEL, xpToNext } from "../config.js";
import { getData } from "../data.js";
import { barTex, BLANK, TEX } from "./form.js";

const TABS = [
  ["profile", "STATUS"],
  ["inventory", "INVENTORY"],
  ["shadows", "SHADOWS"],
  ["skills", "SKILLS"],
  ["quests", "QUESTS"],
];

const short = (n) => (n >= 10000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : String(n));

/** Common frame: 0 close, 1..5 tabs, 6 header. */
export function frame(form, player, active) {
  const d = getData(player);
  form.screenId = active;
  form.slot(0, "", BLANK, () => undefined, "Close");
  TABS.forEach(([id, label], i) => {
    form.slot(i + 1, id === active ? label : `§7${label}`, id === active ? TEX + "tab_active" : BLANK, () => id, label);
  });
  const next = xpToNext(d.level);
  const xpText = d.level >= MAX_LEVEL ? "MAX" : `${short(d.xp)}/${short(next)} XP`;
  form.display(
    6,
    `§f${player.name.length > 12 ? `${player.name.slice(0, 11)}.` : player.name} §eLV${d.level} §b${xpText}`,
    barTex("xp", d.level >= MAX_LEVEL ? 1 : d.xp, d.level >= MAX_LEVEL ? 1 : next),
    `§bHUNTER: §f${player.name}  §eLV ${d.level} §7(${xpText})`,
  );
}
