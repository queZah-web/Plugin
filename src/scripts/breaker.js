// Row one is the hopper. Rows two and three are the tray. Hit the machine to start or stop it.
import { world } from "@minecraft/server";
import { SALVAGE } from "./data.js";
import { fitsOf } from "./arms.js";
import { every, guard, inventoryOf, overworld, stacks, t } from "./util.js";

const HOPPER = 9;
const running = "hollow:running";

function fits(tray, wanted) {
  const room = new Map();
  let free = 0;
  for (let i = HOPPER; i < tray.size; i++) {
    const s = tray.getItem(i);
    if (!s) free++;
    else room.set(s.typeId, (room.get(s.typeId) ?? 0) + s.maxAmount - s.amount);
  }
  for (const s of wanted) {
    const left = (room.get(s.typeId) ?? 0) - s.amount;
    room.set(s.typeId, Math.max(0, left));
    if (left < 0 && --free < 0) return false;
  }
  return true;
}

function stow(tray, stack) {
  for (let i = HOPPER; i < tray.size && stack.amount; i++) {
    const s = tray.getItem(i);
    if (!s) { tray.setItem(i, stack); return; }
    if (s.typeId !== stack.typeId || s.amount >= s.maxAmount) continue;
    const n = Math.min(stack.amount, s.maxAmount - s.amount);
    s.amount += n;
    tray.setItem(i, s);
    if (n === stack.amount) return;
    stack.amount -= n;
  }
}

/** Breaks one item. @returns "ok" | "empty" | "full" */
export function crush(machine) {
  const box = inventoryOf(machine);
  for (let i = 0; i < HOPPER; i++) {
    const s = box.getItem(i), yields = s && SALVAGE[s.typeId];
    if (!yields) continue;
    // worn tools give back less
    const d = s.getComponent("minecraft:durability");
    const health = d ? Math.max(0.25, 1 - d.damage / d.maxDurability) : 1;
    const out = Object.entries(yields).flatMap(([id, n]) => {
      const x = n * health, whole = Math.floor(x) + (Math.random() < x % 1 ? 1 : 0);
      return stacks(id, whole);
    });
    for (const id of fitsOf(s)) out.push(...stacks(id, 1)); // fittings come off whole
    if (!fits(box, out)) return "full";
    if (s.amount > 1) { s.amount--; box.setItem(i, s); } else box.setItem(i);
    for (const o of out) stow(box, o);
    return "ok";
  }
  return "empty";
}

world.afterEvents.entityHitEntity.subscribe(guard("breaker", ({ damagingEntity, hitEntity }) => {
  if (hitEntity.typeId !== "hollow:breaker" || damagingEntity.typeId !== "minecraft:player") return;
  const on = !hitEntity.getProperty(running);
  hitEntity.setProperty(running, on);
  hitEntity.dimension.playSound(on ? "block.grindstone.use" : "random.lever_click", hitEntity.location, { pitch: 0.6 });
  damagingEntity.onScreenDisplay.setActionBar(t(on ? "hollow.breaker.on" : "hollow.breaker.off"));
}));

every(40, "crush", () => {
  for (const m of overworld().getEntities({ type: "hollow:breaker" })) {
    if (!m.getProperty(running)) continue;
    const state = crush(m);
    if (state === "ok") {
      m.dimension.playSound("block.grindstone.use", m.location, { pitch: 0.5 + Math.random() * 0.15, volume: 0.8 });
      continue;
    }
    m.setProperty(running, false);
    m.dimension.playSound("random.lever_click", m.location, { pitch: 0.5 });
    for (const p of m.dimension.getPlayers({ location: m.location, maxDistance: 8 })) p.onScreenDisplay.setActionBar(t(`hollow.breaker.${state}`));
  }
});
