// Orders for working shadows, and the small menu of one shadow.
import { healWithMp, healCost } from "../army/give.js";
import { entityOf, setOrder, summonedList } from "../army/army.js";
import { JOBS } from "../army/jobs.js";
import { deliver, startWork, stopAll, targetBlock, workLabel } from "../army/work.js";
import { getData, markDirty } from "../data.js";
import { iconOf, prettyId } from "../vault/items.js";
import { ask, icon } from "./form.js";

const toast = (player, msg) => player.onScreenDisplay.setActionBar(msg);

/** Work orders for one shadow, or for every summoned shadow. */
export async function workMenu(player, s) {
  const d = getData(player);
  const list = summonedList(player).filter(([x]) => !s || x.id === s.id);
  if (!list.length) return toast(player, "§7Summon a shadow first");
  const busy = list.filter(([x]) => x.work);
  const look = targetBlock(player);
  const haul = Object.entries(d.haul ?? {}).sort((a, b) => b[1] - a[1]);
  const toBag = d.haulTo === "BAG";
  const body = [
    s ? `§f${s.name}§7: ${s.work ? `§bworking (${workLabel(s)})` : "free"}` : `§7Summoned: §f${list.length}  §7Working: §b${busy.length}`,
    "§7They work within 16 blocks of where you stand now.",
    haul.length ? `§7Carrying: ${haul.slice(0, 4).map(([id, n]) => `§f${n} ${prettyId(id)}`).join("§7, ")}${haul.length > 4 ? ` §7+${haul.length - 4}` : ""}` : "",
  ].filter(Boolean).join("\n");
  const jobs = Object.keys(JOBS).filter((j) => j !== "TARGET" || look);
  const choices = jobs.map((j) => ({
    text: j === "TARGET" ? `§b${prettyId(look)}\n§7The block you look at` : `§b${JOBS[j].label}\n§7${JOBS[j].desc}`,
    icon: iconOf(j === "TARGET" ? look : JOBS[j].icon),
    run: () => {
      const err = startWork(player, s ? [s.id] : undefined, j, j === "TARGET" ? look : undefined);
      toast(player, err ? `§c${err}` : `§5${s ? s.name : `${list.length} shadows`} §7> §b${j === "TARGET" ? prettyId(look) : JOBS[j].label}`);
    },
  }));
  if (busy.length) choices.unshift({ text: "§cSTOP WORKING", icon: icon("no"), run: () => (stopAll(player, s ? [s.id] : undefined), toast(player, "§7Work stopped")) });
  choices.push({
    text: `Deliver to: ${toBag ? "§eMY BAG" : "§bSYSTEM INVENTORY"}`, icon: icon("drop"),
    run: () => {
      d.haulTo = toBag ? "VAULT" : "BAG";
      markDirty(player);
      return workMenu(player, s);
    },
  });
  if (haul.length) choices.push({ text: "Take everything now", icon: icon("gift"), run: async () => void (await deliver(player, "BAG")) });
  const i = await ask(player, s ? `${s.name}: WORK` : "ARMY WORK", body, choices);
  if (i !== undefined) await choices[i].run();
}

/**
 * Small menu when the owner taps a shadow with an empty hand.
 * @returns {Promise<string|undefined>} screen to open next
 */
export async function shadowMenu(player, s) {
  const e = entityOf(player, s.id);
  if (!e) return undefined;
  const h = e.getComponent("minecraft:health");
  const hurt = h && h.currentValue < h.effectiveMax - 0.5;
  const choices = [
    { text: s.work ? `§bWORK: ${workLabel(s)}` : "§bWORK", icon: iconOf("minecraft:iron_pickaxe"), run: () => workMenu(player, s) },
    {
      text: hurt ? `§aHEAL §7(${healCost(e)} MP)` : "§7Full health", icon: icon("vit"),
      run: () => toast(player, !hurt ? `§7${s.name} is at full health` : healWithMp(player, e) ? `§a${s.name} is restored` : "§9Not enough MP"),
    },
    {
      text: s.guard ? "§aFOLLOW ME" : "§eSTAY HERE", icon: icon("arrow"),
      run: () => {
        const order = s.guard ? "FOLLOW" : "STAY";
        setOrder(player, s.id, order);
        toast(player, order === "STAY" ? `§e${s.name} guards this spot` : `§a${s.name} follows you`);
      },
    },
    { text: "GEAR & PROFILE", icon: icon("party"), run: () => "shadow" },
  ];
  const body = [`§cHP §f${Math.ceil(h?.currentValue ?? 0)}/${Math.round(h?.effectiveMax ?? 0)}`, "§7Tip: tap a shadow while holding food, armor, a weapon or a tool to give it."].join("\n");
  const i = await ask(player, s.name, body, choices);
  return i === undefined ? undefined : await choices[i].run();
}
