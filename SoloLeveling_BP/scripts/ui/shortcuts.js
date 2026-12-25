// Touching your own summoned shadow:
//   holding something it can use -> give it          empty hand -> small menu
//   sneaking (interact or hit)   -> its full profile
import { Player, system, world } from "@minecraft/server";
import { findRecord, metaOf } from "../army/army.js";
import { give, useOf } from "../army/give.js";
import { flash } from "../stats.js";
import { stateOf } from "./army_screen.js";
import { openSystem } from "./screens.js";
import { shadowMenu } from "./work_screen.js";

function openProfile(player, sid) {
  const st = stateOf(player);
  st.selected = sid;
  st.bagSel = -1;
  st.confirm = false;
  openSystem(player, "shadow");
}

/** playerId -> tick of the last touch (holding the button repeats the event) */
const last = new Map();
const menuOpen = new Set();

world.beforeEvents.playerInteractWithEntity.subscribe((ev) => {
  const { player, itemStack: item } = ev;
  const m = metaOf(ev.target);
  if (!m || m.playerId !== player.id) return;
  const s = findRecord(player, m.sid);
  if (!s) return;
  const sneak = player.isSneaking;
  if (!sneak && item && !useOf(s, item)) return;
  ev.cancel = true;
  const again = system.currentTick - (last.get(player.id) ?? -99) < 8;
  last.set(player.id, system.currentTick);
  if (again) return;
  system.run(async () => {
    if (sneak) return openProfile(player, m.sid);
    if (item) {
      const r = give(player, s, player.selectedSlotIndex);
      flash(player, r.error ? `§c${r.error}` : r.text, 50);
      return;
    }
    if (menuOpen.has(player.id)) return;
    menuOpen.add(player.id);
    try {
      if ((await shadowMenu(player, s)) === "shadow") openProfile(player, m.sid);
    } catch (e) {
      console.warn(`[SL] shadow menu: ${e}`);
    } finally {
      menuOpen.delete(player.id);
    }
  });
});

// Mobile players "tap" = hit. Owner hits on shadows never deal damage.
world.afterEvents.entityHitEntity.subscribe(({ damagingEntity, hitEntity }) => {
  if (!(damagingEntity instanceof Player) || !damagingEntity.isSneaking) return;
  const m = metaOf(hitEntity);
  if (m && m.playerId === damagingEntity.id) openProfile(damagingEntity, m.sid);
});

world.afterEvents.playerLeave.subscribe(({ playerId }) => {
  last.delete(playerId);
  menuOpen.delete(playerId);
});
