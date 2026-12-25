// SystemForm: builds ActionFormData that the resource pack re-skins into the
// System UI. Each layout has fixed button indices (see tools/gen_ui.py).
// If a player turns "Custom UI" off, the same form is shown as a plain list.
import { system } from "@minecraft/server";
import { ActionFormData, FormCancelationReason, ModalFormData } from "@minecraft/server-ui";
import { getData } from "../data.js";

export const TEX = "textures/sl/ui/";
export const BLANK = TEX + "blank";
const LIST_PREFIX = "sl:l|";
/** Small icons for list buttons: textures/sl/ui/icons/<name>.png */
export const icon = (name) => `${TEX}icons/${name}`;
/** Layouts with their own small window; all others open inside the System window. */
const WINDOWS = { popup: "slp:", quick: "slq:" };
const MODAL_PREFIX = "slm:";

/** Dark grey, dark purple and dark red can't be read on the dark blue glass: use the bright tone there. */
const readable = (t) => (typeof t === "string" ? t.replaceAll("§8", "§7").replaceAll("§5", "§d").replaceAll("§4", "§c") : t);

/** Progress bar texture path. kind: xp|hp|mp|fatigue|stamina */
export function barTex(kind, cur, max) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, cur / max)) : 0;
  return `${TEX}bars/${kind}_${Math.round(ratio * 20)}`;
}

/**
 * @typedef {{text:string, icon?:string, onPress?:Function, display?:boolean, classic?:string, value?:any}} Slot
 */
export class SystemForm {
  /**
   * @param {"profile"|"quest"|"list"|"vault"|"army"|"troops"|"shadow"|"popup"|"quick"} layout
   * @param {string} title
   */
  constructor(layout, title) {
    this.layout = layout;
    this.title = title;
    /** @type {string | import("@minecraft/server").RawMessage} */
    this.bodyText = "";
    /** @type {Slot[]} */
    this.slots = [];
    /** @type {Slot[]} */
    this.list = [];
    /** Screen to reopen when a non-button element is pressed (set by frame()). */
    this.screenId = undefined;
  }

  /** @param {string | import("@minecraft/server").RawMessage} text */
  body(text) {
    this.bodyText = text;
    return this;
  }

  /**
   * Fixed-position element.
   * `classic` is the label used when Custom UI is off (defaults to `text`).
   */
  slot(index, text, icon, onPress, classic) {
    this.slots[index] = { text, icon, onPress, classic };
    return this;
  }

  /**
   * Display-only element (bars, header): never a button in the custom UI.
   * `classic` replaces the text when Custom UI is off ("" = leave it out).
   */
  display(index, text, icon, classic) {
    this.slots[index] = { text, icon, display: true, classic };
    return this;
  }

  /** Button in the scrolling list area (list layout). */
  button(text, icon, onPress) {
    this.list.push({ text, icon, onPress });
    return this;
  }

  /**
   * Shows the form and runs the pressed element's handler.
   * Returns the handler's return value (used for navigation), or undefined
   * if the form was closed.
   * @param {import("@minecraft/server").Player} player
   */
  async show(player) {
    const custom = getData(player).customUi;
    const form = new ActionFormData();
    /** @type {(Slot|undefined)[]} */
    const map = [];

    if (custom) {
      form.title(WINDOWS[this.layout] ? WINDOWS[this.layout] + this.title : `sl:${this.layout}|${this.title}`);
      form.body(readable(this.bodyText));
      for (let i = 0; i < this.slots.length; i++) {
        const s = this.slots[i] ?? { text: "", display: true };
        form.button(readable(s.text), s.icon ?? BLANK);
        map.push(s);
      }
      for (const s of this.list) {
        form.button(LIST_PREFIX + readable(s.text), s.icon && s.icon !== BLANK ? s.icon : icon("arrow"));
        map.push(s);
      }
    } else {
      // Classic fallback: display elements become body lines.
      const extra = this.slots.filter((s) => s?.display).map((s) => s.classic ?? s.text).filter(Boolean);
      form.title(this.title);
      const head = [...extra, ""].join("\n") + "\n";
      form.body(typeof this.bodyText === "string" ? head + this.bodyText : { rawtext: [{ text: head }, this.bodyText] });
      for (const s of [...this.slots, ...this.list]) {
        const text = s?.classic ?? s?.text;
        if (!s || s.display || !text || !s.onPress) continue;
        if (s.icon && s.icon !== BLANK && !s.icon.includes("/sl/ui/")) form.button(text, s.icon);
        else form.button(text);
        map.push(s);
      }
    }

    const res = await showForm(player, form);
    if (!res || res.canceled || res.selection === undefined) return undefined;
    const picked = map[res.selection];
    // Pressing a display-only element just refreshes the current screen.
    return picked?.onPress ? await picked.onPress() : this.screenId;
  }
}

/** ModalFormData (sliders, dropdowns, text...) in the System skin. */
export function modalForm(player, title) {
  return new ModalFormData().title(getData(player).customUi ? MODAL_PREFIX + title : title);
}

/**
 * Small System window with a text and a few choices.
 * Returns the index of the pressed choice, or undefined if it was closed.
 * @param {{text:string, icon?:string}[]} choices
 */
export async function ask(player, title, body, choices) {
  const form = new SystemForm("popup", title).body(body);
  form.slot(0, "", BLANK, () => undefined);
  let picked;
  choices.forEach((c, i) => form.button(c.text, c.icon ?? BLANK, () => void (picked = i)));
  await form.show(player);
  return picked;
}

/** Yes / No question. */
export const confirm = async (player, title, body, yes = "§cYes") =>
  (await ask(player, title, body, [{ text: yes, icon: icon("check") }, { text: "No", icon: icon("no") }])) === 0;

/** form.show() that waits while the player is busy (e.g. chat still open). */
export async function showForm(player, form) {
  for (let i = 0; i < 120; i++) {
    if (!player.isValid) return undefined;
    const res = await form.show(player);
    if (res.cancelationReason !== FormCancelationReason.UserBusy) return res;
    await system.waitTicks(i < 20 ? 1 : 5);
  }
  return undefined;
}
