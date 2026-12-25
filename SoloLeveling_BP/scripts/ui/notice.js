// System notifications ("NOTIFICATION" window) shown through the title channel.
// The resource pack (ui/hud_screen.json) skins titles that start with "sl:n|".
import { getData } from "../data.js";

const TAG = "sl:n|";

/**
 * Same arguments as player.onScreenDisplay.setTitle().
 * @param {import("@minecraft/server").Player} player
 * @param {string} title
 * @param {import("@minecraft/server").TitleDisplayOptions} [options]
 */
export function notify(player, title, options) {
  if (!getData(player).customUi) return player.onScreenDisplay.setTitle(title, options);
  let subtitle = options?.subtitle ?? "";
  if (!title.trim()) [title, subtitle] = [String(subtitle), " "]; // subtitle-only message: use it as the title
  player.onScreenDisplay.setTitle(TAG + title, { ...options, subtitle });
}
