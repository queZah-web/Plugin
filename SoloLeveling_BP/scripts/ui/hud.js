// Encodes the hunter's vitals for the System HUD (ui/hud_screen.json).
// Format: "sl:h|" + bar codes + fixed-width ASCII fields. The widths must match
// HUD_FIELDS in tools/gen_ui.py (JSON UI cuts the text by byte position).
const TAG = "sl:h|";

const code = (letter, cur, max) => letter + String(Math.round(Math.max(0, Math.min(1, max > 0 ? cur / max : 0)) * 20)).padStart(2, "0");
const left = (text, width) => text.slice(0, width).padEnd(width);
const right = (text, width) => text.slice(0, width).padStart(width);
/** Two centred fields (3 and 4 wide): the one that matches the digit count is used, so the number is always exactly centred. */
const level = (n) => {
  const t = String(n).slice(0, 4);
  const mid = (width) => t.padStart((width + t.length) / 2).padEnd(width);
  return t.length % 2 ? mid(3) + "    " : "   " + mid(4);
};

/** @param {{hp:number, hpMax:number, mp:number, mpMax:number, level:number, xpPct:number, fatigue:number}} v */
export function hudText(v) {
  return TAG +
    code("h", v.hp, v.hpMax) + code("m", v.mp, v.mpMax) + code("x", v.xpPct, 100) + code("f", v.fatigue, 100) +
    left(`HP ${v.hp}/${v.hpMax}`, 13) + left(`MP ${v.mp}/${v.mpMax}`, 13) + level(v.level) +
    right(`XP ${v.xpPct}%`, 8) + right(`FTG ${v.fatigue}`, 8);
}
