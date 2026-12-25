// The seabed chart: which way and how far, never exact numbers on a grid.
import { system } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { known } from "./sites.js";
import { fairClock, tinkerAt } from "./folk.js";
import { all as stalls } from "./stall.js";
import { gridOf } from "./sites.js";
import { SITES } from "./plans.js";
import { nearest } from "./wreck.js";
import { mapCentre, mapHalf } from "./edge.js";
import { guard, nameOf, t } from "./util.js";

const WINDS = ["n", "ne", "e", "se", "s", "sw", "w", "nw"];
export const bearing = (from, to) => WINDS[Math.round((Math.atan2(to.x - from.x, -(to.z - from.z)) / (Math.PI * 2)) * 8 + 8) % 8];

export function entries(at) {
  const all = known(at).map((s) => ({ key: s.kind, x: s.x, z: s.z, d: s.d, safe: !!SITES[s.kind].safe })), w = nearest(at);
  if (w) all.push({ key: "wreck", x: w.x, z: w.z, d: w.d });
  return all.sort((a, b) => a.d - b.d).slice(0, 10);
}
export const itemComponents = {
  "hollow:chart": {
    onUse: guard("chart", ({ source }) => system.run(() => {
      const at = source.location, m = mapCentre(), body = [];
      for (const e of entries(at)) {
        body.push({ text: e.safe ? "§a" : "§6" }, t(`hollow.site.${e.key}`), { text: "§r\n   " }, t(`hollow.wind.${bearing(at, e)}`), { text: `, ${Math.round(e.d / 10) * 10} m` });
        if (e.key === "fair") { const s = fairClock(); body.push({ text: "  §7" }, t(s > 0 ? "hollow.fair.closes" : "hollow.fair.opens", Math.ceil(Math.abs(s) / 60))); }
        if (e.key === "cistern" && gridOf(e).join() === tinkerAt().join()) body.push({ text: "  §7" }, t("hollow.shop.tinker"));
        body.push({ text: "§r\n" });
      }
      for (const s of stalls().map((s) => ({ ...s, d: Math.hypot(s.x - at.x, s.z - at.z) })).sort((a, b) => a.d - b.d).slice(0, 5)) {
        body.push({ text: `§b${s.name}: ` }, nameOf("hollow:stall"), { text: "§r\n   " }, t(`hollow.wind.${bearing(at, s)}`), { text: `, ${Math.round(s.d / 10) * 10} m\n` });
      }
      if (!body.length) body.push(t("hollow.chart.empty"), { text: "\n" });
      const left = Math.round(mapHalf() - Math.max(Math.abs(at.x - m.x), Math.abs(at.z - m.z)));
      body.push({ text: "\n§7" }, t("hollow.chart.edge", Math.max(0, left)));
      new ActionFormData().title(nameOf("hollow:chart")).body({ rawtext: body }).button(t("hollow.ui.back")).show(source).catch((e) => console.error(`[hollowtide] chart: ${e}`));
    })),
  },
};
