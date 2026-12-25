// The brine works still breathe. Diver's gear keeps most of it out.
import { world, EntityDamageCause, EquipmentSlot } from "@minecraft/server";
import { FUMES } from "./config.js";
import { SITES } from "./plans.js";
import { known } from "./sites.js";
import { isArmed } from "./arms.js";
import { every, isCreative, t } from "./util.js";

const dose = new Map();
const SLOTS = [EquipmentSlot.Head, EquipmentSlot.Chest, EquipmentSlot.Legs, EquipmentSlot.Feet];

export function filtered(player) {
  const eq = player.getComponent("minecraft:equippable");
  let f = 0;
  SLOTS.forEach((s, i) => { const id = eq?.getEquipment(s)?.typeId ?? ""; f += (/^hollow:diver_/.test(id) ? FUMES.diver : /^hollow:oilskin_/.test(id) ? FUMES.oilskin : [0, 0, 0, 0])[i]; });
  return f;
}
export const inFumes = (at) => known(at).find((s) => SITES[s.kind].fumes && s.d < SITES[s.kind].fumes && at.y > s.y - 8 && at.y < s.y + 24);
export const doseOf = (player) => dose.get(player.id) ?? 0;

export function breathe(player) {
  let d = doseOf(player);
  const zone = player.dimension.id === "minecraft:overworld" && inFumes(player.location);
  if (zone) d += FUMES.gain * (1 - filtered(player));
  else d -= player.isInWater ? FUMES.rinse : FUMES.fade;
  d = Math.min(100, Math.max(0, d));
  if (d) dose.set(player.id, d); else dose.delete(player.id);
  if (zone) for (let i = 0; i < 5; i++) {
    const a = Math.random() * 6.28, r = 3 + Math.random() * 9;
    try { player.spawnParticle("hollow:fume", { x: player.location.x + Math.cos(a) * r, y: player.location.y + Math.random() * 2.5, z: player.location.z + Math.sin(a) * r }); } catch { break; }
  }
  if (!d) return;
  if (!isArmed(player) || d > 40) {
    const n = Math.round(d / 10);
    player.onScreenDisplay.setActionBar({ rawtext: [{ text: d >= FUMES.hurtAt ? "§c" : "§e" }, t("hollow.fumes"), { text: ` ${"|".repeat(n)}§8${"|".repeat(10 - n)}` }] });
  }
  if (isCreative(player) || d < FUMES.hurtAt) return;
  if (d >= 90) player.addEffect("nausea", 100, { showParticles: false });
  player.applyDamage(d >= 90 ? 3 : 1, { cause: EntityDamageCause.magic });
}
every(20, "fumes", () => { for (const p of world.getPlayers()) breathe(p); });
world.afterEvents.playerLeave.subscribe(({ playerId }) => dose.delete(playerId));
world.afterEvents.entityDie.subscribe(({ deadEntity }) => { dose.delete(deadEntity.id); }, { entityTypes: ["minecraft:player"] });
