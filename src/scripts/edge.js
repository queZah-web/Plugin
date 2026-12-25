// The map ends where the sea did. Past it the air is brine.
import { world, EntityDamageCause } from "@minecraft/server";
import { MAP } from "./config.js";
import { every, isCreative, t } from "./util.js";

let half;
export const mapHalf = () => (half ??= world.getDynamicProperty("hollow:half") ?? MAP.half);
export function setMapHalf(n) { world.setDynamicProperty("hollow:half", (half = n)); }
export function mapCentre() {
  const { x, z } = world.getDefaultSpawnLocation();
  return { x, z };
}

/** >0 = blocks past the edge */
export function pastEdge({ x, z }) {
  const c = mapCentre();
  return Math.max(Math.abs(x - c.x), Math.abs(z - c.z)) - mapHalf();
}

every(20, "edge", () => {
  for (const p of world.getPlayers()) {
    if (p.dimension.id !== "minecraft:overworld") continue;
    const past = pastEdge(p.location);
    if (past < -MAP.warn) continue;
    if (past <= 0) { p.onScreenDisplay.setActionBar(t("hollow.edge.near", Math.ceil(-past))); continue; }
    p.onScreenDisplay.setActionBar(t("hollow.edge.past"));
    if (isCreative(p)) continue;
    p.addEffect("blindness", 60, { showParticles: false });
    p.applyDamage(MAP.burn + Math.floor(past / MAP.burnPer), { cause: EntityDamageCause.selfDestruct });
    p.playSound("random.fizz", { pitch: 0.6, volume: 0.6 });
  }
});
