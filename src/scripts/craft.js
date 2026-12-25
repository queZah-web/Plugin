import { world } from "@minecraft/server";
import { recipe } from "./data.js";
import { isArmed } from "./arms.js";
import { count, every, give, inventoryOf, load, nameOf, save, take } from "./util.js";

const QUEUE = "hollow:queue", PLANS = "hollow:plans";
export const MAX_QUEUE = 8;

export const plans = (player) => load(player, PLANS, []);
export const knows = (player, r) => !r.study || plans(player).includes(r.id);
export const queueOf = (player) => load(player, QUEUE, []);

export function affordable(player, r) {
  const bag = inventoryOf(player);
  return Math.min(...Object.entries(r.need).map(([id, n]) => Math.floor(count(bag, id) / n)));
}

/** @returns {string|undefined} lang key of the reason it was refused */
export function start(player, id, times, tier) {
  const r = recipe(id);
  if (!r || times < 1) return "hollow.err.short";
  if (r.tier > tier) return "hollow.err.tier";
  if (!knows(player, r)) return "hollow.err.plan";
  if (affordable(player, r) < times) return "hollow.err.short";
  const q = queueOf(player);
  if (q.length >= MAX_QUEUE) return "hollow.err.queue";
  const bag = inventoryOf(player);
  for (const [item, n] of Object.entries(r.need)) take(bag, item, n * times);
  q.push([id, times, r.secs]);
  save(player, QUEUE, q);
}

export function cancel(player, index) {
  const q = queueOf(player);
  const [job] = q.splice(index, 1);
  if (!job) return;
  save(player, QUEUE, q);
  for (const [item, n] of Object.entries(recipe(job[0])?.need ?? {})) give(player, item, n * job[1]);
}

export function study(player, id, tier) {
  const r = recipe(id), bag = inventoryOf(player);
  if (!r?.study || knows(player, r)) return "hollow.err.plan";
  if (r.tier > tier) return "hollow.err.tier";
  if (count(bag, r.out) < 1) return "hollow.err.sample";
  if (count(bag, "hollow:brass") < r.study) return "hollow.err.brass";
  take(bag, r.out, 1);
  take(bag, "hollow:brass", r.study);
  save(player, PLANS, [...plans(player), id]);
}

/** One second of work on the front job. */
export function work(player) {
  const q = queueOf(player);
  if (!q.length) return;
  const job = q[0], r = recipe(job[0]);
  if (!r) { q.shift(); save(player, QUEUE, q); return; } // recipe removed in an update
  if (--job[2] <= 0) {
    give(player, r.out, r.amount);
    player.playSound("random.anvil_use", { pitch: 1.6, volume: 0.35 });
    job[1]--;
    job[2] = r.secs;
    if (job[1] <= 0) q.shift();
  }
  save(player, QUEUE, q);
  if (q.length && !isArmed(player)) {
    const next = recipe(q[0][0]);
    player.onScreenDisplay.setActionBar({ rawtext: [{ text: "§7⚒ §f" }, nameOf(next?.out ?? r.out), { text: ` §6${q[0][2]}s §7×${q[0][1]}${q.length > 1 ? `  +${q.length - 1}` : ""}` }] });
  }
}

every(20, "craft", () => { for (const p of world.getPlayers()) work(p); });
