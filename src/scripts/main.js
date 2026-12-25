import { world, system, CommandPermissionLevel, CustomCommandParamType, CustomCommandStatus } from "@minecraft/server";
import * as gather from "./gather.js";
import * as menu from "./menu.js";
import { emptied } from "./scatter.js";
import { nearest } from "./wreck.js";
import { mapHalf, setMapHalf } from "./edge.js";
import { give, guard, t } from "./util.js";
import "./breaker.js";
import "./arms.js";
import * as mooring from "./mooring.js"; // before hull and doors: strangers are turned away first
import * as hull from "./hull.js";
import * as doors from "./doors.js";
import * as raid from "./raid.js";
import * as chart from "./chart.js";
import "./fumes.js";
import "./folk.js";
import * as stall from "./stall.js";

system.beforeEvents.startup.subscribe(({ blockComponentRegistry, itemComponentRegistry, customCommandRegistry }) => {
  for (const [id, c] of Object.entries({ ...gather.components, ...menu.blockComponents, ...hull.blockComponents, ...doors.blockComponents, ...mooring.blockComponents, ...stall.blockComponents })) blockComponentRegistry.registerCustomComponent(id, c);
  blockComponentRegistry.registerCustomComponent("hollow:slot", { onBreak: guard("slot", ({ block }) => emptied(block.location)) });
  for (const [id, c] of Object.entries({ ...menu.itemComponents, ...hull.itemComponents, ...doors.itemComponents, ...raid.itemComponents, ...chart.itemComponents })) itemComponentRegistry.registerCustomComponent(id, c);
  itemComponentRegistry.registerCustomComponent("hollow:dressing", {
    onConsume: guard("dressing", ({ source }) => {
      source.addEffect("regeneration", 100, { amplifier: 1, showParticles: false });
      const hp = source.getComponent("minecraft:health");
      hp?.setCurrentValue(Math.min(hp.effectiveMax, hp.currentValue + 4));
    }),
  });

  customCommandRegistry.registerCommand({
    name: "hollow:edge", description: "hollow.cmd.edge", permissionLevel: CommandPermissionLevel.Admin, cheatsRequired: false,
    optionalParameters: [{ name: "size", type: CustomCommandParamType.Integer }],
  }, (_, size) => {
    if (size === undefined) return { status: CustomCommandStatus.Success, message: `${mapHalf() * 2} x ${mapHalf() * 2}` };
    if (size < 400 || size > 20000) return { status: CustomCommandStatus.Failure, message: "400 - 20000" };
    system.run(() => setMapHalf(Math.floor(size / 2)));
    return { status: CustomCommandStatus.Success, message: `${size} x ${size}` };
  });
  customCommandRegistry.registerCommand({
    name: "hollow:wreck", description: "hollow.cmd.wreck", permissionLevel: CommandPermissionLevel.Admin, cheatsRequired: false,
  }, ({ sourceEntity }) => {
    if (!sourceEntity) return { status: CustomCommandStatus.Failure };
    const w = nearest(sourceEntity.location);
    return w ? { status: CustomCommandStatus.Success, message: `${w.x} ${w.y} ${w.z}  (${Math.round(w.d)}m)` } : { status: CustomCommandStatus.Failure, message: "-" };
  });
});

world.afterEvents.playerSpawn.subscribe(guard("arrive", ({ player, initialSpawn }) => {
  if (!initialSpawn || player.getDynamicProperty("hollow:arrived")) return;
  player.setDynamicProperty("hollow:arrived", true);
  give(player, "hollow:logbook", 1);
  give(player, "hollow:shale_hatchet", 1);
  player.sendMessage({ rawtext: [{ text: "§6" }, t("hollow.msg.arrive")] });
}));
