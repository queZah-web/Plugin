// QUESTS tab: the Daily Quest "Preparation to Become Powerful".
import { getData } from "../data.js";
import { claimDaily, DAILY_REWARD_POINTS, DAILY_TASKS, dailyOf, isComplete, penaltyEnabled } from "../quests/daily.js";
import { instanceOf, leaveDungeon } from "../gates/dungeon.js";
import { barTex, BLANK, icon, SystemForm } from "./form.js";
import { frame } from "./frame.js";

export async function questsScreen(player) {
  const q = dailyOf(player);
  const d = getData(player);
  const form = new SystemForm("quest", "QUESTS");
  frame(form, player, "quests");
  form.display(7, d.penalty ? "§c§lPENALTY ZONE" : "§eDAILY QUEST", BLANK, "§eDaily Quest: Preparation to Become Powerful");
  DAILY_TASKS.forEach((t, i) => {
    const cur = Math.min(q[t.key] ?? 0, t.goal);
    const done = cur >= t.goal;
    form.display(8 + i, `${done ? "§a" : "§f"}${t.name} §7- ${t.how}`, barTex(done ? "stamina" : "mp", cur, t.goal),
      `${done ? "§a[DONE]" : "§7[    ]"} §f${t.name} §8(${t.how}) §f${cur}/${t.goal}`);
    form.display(12 + i, "", icon(done ? "check" : "uncheck"));
    form.display(16 + i, `${done ? "§a" : "§b"}${cur}§7/${t.goal}`, BLANK, "");
  });
  form.body([
    d.penalty ? "§cYou are in the Penalty Zone. Survive!" : "",
    `§bReward: §f+${DAILY_REWARD_POINTS} stat points, full recovery, XP`,
    penaltyEnabled() ? "§cFailing it sends you to the Penalty Zone." : "§8Penalty Zone is off on this server.",
  ].filter(Boolean).join("\n"));
  const complete = isComplete(q);
  form.slot(20, q.claimed ? "§7CLAIMED - BACK TOMORROW" : complete ? "§a§lCLAIM REWARD" : "§7COMPLETE ALL TASKS", BLANK, () => {
    const err = claimDaily(player);
    if (err) player.onScreenDisplay.setActionBar(`§c${err}`);
    return "quests";
  }, q.claimed ? "§8Reward claimed (come back tomorrow)" : complete ? "§aCLAIM REWARD" : "§8Complete all tasks to claim");
  form.button("§bNEARBY GATES", icon("gate"), () => "gates");
  form.button(d.jobPending ? "§6§lJOB CHANGE §r§e(choose!)" : "§6JOB CHANGE", icon("job"), () => "job");
  form.button("§eTITLES", icon("title"), () => "titles");
  form.button("§bHUNTER ASSOCIATION", icon("association"), () => "association");
  form.button("§aPARTY", icon("party"), () => "party");
  form.button("§6GUILD", icon("guild"), () => "guild");
  const inst = instanceOf(player);
  if (inst) {
    const canLeave = !inst.red || inst.state === "cleared";
    form.button(canLeave ? "§cLEAVE DUNGEON" : "§7Red Gate: no way out", icon("exit"), () => {
      if (!canLeave) return player.onScreenDisplay.setActionBar("§cDefeat the boss first."), "quests";
      leaveDungeon(player, "§b[System] §7You left the dungeon.");
      return undefined;
    });
  }
  form.button("§bBack to Status", icon("back"), () => "profile");
  return form.show(player);
}
