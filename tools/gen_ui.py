#!/usr/bin/env python3
"""Generates the JSON UI of the System: ui/sl_ui.json, ui/server_form.json, ui/hud_screen.json.

Forms are recognised by the title prefix (see scripts/ui/form.js):
  sl:<layout>|   full System window        slp:  small notice window (choices / confirmations)
  slq:           quick skill bar           slm:  modal form (sliders, dropdowns, text...)
Every element of a layout is a form button at a fixed index. Index maps:
  all    0 close, 1-5 tabs, 6 hunter name + XP bar
  profile 7-11 stats, 12-14 HP/MP/fatigue, 15 distribute, 16 settings, 17 rank emblem
  quest  7 title, 8-11 tasks (text+bar), 12-15 check boxes, 16-19 counters, 20 claim
  vault  7,8,65 sub-tabs, 9 capacity, 10-12 pager, 13-15 filter/sort/stack, 16-18 actions, 19 icon, 20-64 grid
  army   7 head, 9 name, 10-12 pager, 13-15 actions, 19 picture, 20-27 cards, 28-29 bars, 32-34 actions (also shop, skills, gates)
  troops army + 35-36 actions (the Shadow Army itself)
  shadow 7,16-18,30,31 actions, 9 name, 19 picture, 28-29 bars, 33-38,76,77 gear, 39 hint, 40-75 bag, 78-81 orders, 82-85 tools
  slq    0 close, 1-4 skills, 5 MP bar
"""
import json, os

RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SoloLeveling_RP")
T = "textures/sl/ui/"
COL = "form_buttons"
WHITE, ICE, CYAN, DIM = [1.0, 1.0, 1.0], [0.84, 0.95, 1.0], [0.45, 0.85, 1.0], [0.42, 0.62, 0.8]
W, H = 392, 206


# ---------------------------------------------------------------- primitives
def anchor(e, at):
    if at:
        e["anchor_from"] = e["anchor_to"] = at
    return e


def panel(size, *controls, i=None, **kw):
    e = {"type": "panel", "size": size, "collection_name": COL, **kw}
    if i is not None:
        e["collection_index"] = i
    if controls:
        e["controls"] = named(controls)
    return e


def named(controls):
    out = []
    for n, c in enumerate(controls):
        out.append({c[0]: c[1]} if isinstance(c, tuple) else {f"c{n}": c})
    return out


def row(size, *c, **kw):
    return {"type": "stack_panel", "orientation": "horizontal", "size": size, "collection_name": COL, "controls": named(c), **kw}


def col(size, *c, **kw):
    return {"type": "stack_panel", "orientation": "vertical", "size": size, "collection_name": COL, "controls": named(c), **kw}


def gap(w=None, h=None):
    return {"type": "panel", "size": [w if w is not None else "100%", h if h is not None else "100%"]}


def image(tex, size=("100%", "100%"), at=None, **kw):
    return anchor({"type": "image", "texture": T + tex, "size": list(size), **kw}, at)


def label(text, scale=1.0, color=WHITE, at=None, ten=False, **kw):
    e = {"type": "label", "text": text, "color": color, "shadow": True, **kw}
    if scale != 1.0:
        e["font_scale_factor"] = scale
    if ten:
        e["font_type"] = "MinecraftTen"
    return anchor(e, at)


def bind(name, override=None):
    b = {"binding_name": name, "binding_type": "collection", "binding_collection_name": COL}
    if override:
        b["binding_name_override"] = override
    return b


def view(expr, target):
    return {"binding_type": "view", "source_property_name": expr, "target_property_name": target}


def btext(i, scale=0.8, at=None, strip=None, **kw):
    """Label showing the text of form button i (minus the given markers)."""
    e = label("#form_button_text", scale, at=at, **{"layer": 3, **kw})
    e["bindings"] = [bind("#form_button_text")]
    if i is not None:
        e["collection_index"] = i
    if strip:
        expr = "#form_button_text"
        for s in strip:
            expr = f"({expr} - '{s}')"
        e["text"] = "#sl_txt"
        e["bindings"].append(view(expr, "#sl_txt"))
    return e


def bimage(i, size=("100%", "100%"), at=None, **kw):
    """Image showing the texture of form button i."""
    e = anchor({"type": "image", "size": list(size), "bindings": [bind("#form_button_texture", "#texture")], **kw}, at)
    if i is not None:
        e["collection_index"] = i
    return e


def has(token, prop="#form_button_text"):
    return f"(not (({prop} - '{token}') = {prop}))"


def press(i, tex="btn", hover=None, down="btn_pressed", target="button.form_button_click", shown=None, **kw):
    e = {
        "type": "button", "size": ["100%", "100%"], "layer": 1, "sound_name": "random.click", "sound_volume": 1.0,
        "default_control": "default", "hover_control": "hover", "pressed_control": "pressed",
        "$pressed_button_name": target,
        "button_mappings": [
            {"from_button_id": "button.menu_select", "to_button_id": "$pressed_button_name", "mapping_type": "pressed"},
            {"from_button_id": "button.menu_ok", "to_button_id": "$pressed_button_name", "mapping_type": "focused"},
        ],
        "controls": [{"default": image(tex)}, {"hover": image(hover or tex + "_hover")}, {"pressed": image(down)}],
        **kw,
    }
    if target == "button.form_button_click":
        e["bindings"] = [{"binding_type": "collection_details", "binding_collection_name": COL}]
        if shown:
            e["bindings"] += [bind("#form_button_text"), view(shown, "#visible")]
    if i is not None:
        e["collection_index"] = i
    return e


# ---------------------------------------------------------------- widgets
def button(i, size, tex="btn", scale=0.8):
    """Text button; hidden while the form leaves its text empty."""
    return panel(size, ("btn", press(i, tex, shown="(not (#form_button_text = ''))")), ("txt", btext(i, scale)), i=i)


def section(title, w="100%"):
    """Section heading: glowing name over a fading line."""
    return panel([w, 13], ("t", label(title, 0.85, CYAN, "top_left", ten=True, offset=[1, 0])), ("l", image("line", ["100%", 1], "bottom_left")))


def heading(i):
    """Section heading with text coming from the form."""
    return panel(["100%", 13], ("t", btext(i, 0.85, "top_left", offset=[1, 1])), ("l", image("line", ["100%", 1], "bottom_left")), i=i)


def bar(i, h=14, scale=0.75, w="100%"):
    return panel([w, h], ("txt", btext(i, scale, "top_left")), ("bar", bimage(i, ["100%", 5], "bottom_left", layer=2)), i=i)


def glass(size, *content, pad=4):
    return panel(size, ("bg", image("panel", layer=0)),
                 ("in", col([f"100% - {2 * pad}px", f"100% - {2 * pad}px"], *content, layer=2)))


def slot(i, size=20, icon=15):
    return panel([size, size],
                 ("bg", image("slot", layer=0)),
                 ("btn", press(i, "slot", down="slot_hover", shown=f"(not {has('E|')})")),
                 ("sel", {**image("slot_sel", layer=2), "collection_index": i,
                          "bindings": [bind("#form_button_text"), view(has("S|"), "#visible")]}),
                 ("icon", bimage(i, [icon, icon], layer=3)),
                 ("count", btext(i, 0.65, "bottom_right", ["S|", "N|", "E|"], offset=[-2, 0], layer=5)), i=i)


def grid(first, cols, rows, size=20):
    return col([cols * size, rows * size],
               *[row([cols * size, size], *[(f"s{first + r * cols + c}", slot(first + r * cols + c, size)) for c in range(cols)]) for r in range(rows)])


def body(scale=0.8):
    """Scrolling text area showing the form body."""
    return ("scroll@common.scrolling_panel", {
        "anchor_from": "top_left", "anchor_to": "top_left", "size": ["100%", "fill"],
        "$show_background": False, "$scrolling_content": f"sl_ui.body_{round(scale * 100)}",
        "$scroll_size": [4, "100% - 2px"], "$scrolling_pane_size": ["100% - 5px", "100%"], "$scrolling_pane_offset": [0, 0],
        "$scroll_bar_right_padding_size": [0, 0],
    })


BODY_SCALES = (0.7, 0.75, 0.8)


def options():
    """Scrolling list of the form's list buttons (text prefix sl:l|)."""
    n, e = body()
    return (n, {**e, "$scrolling_content": "sl_ui.option_list"})


def picture(i, size, icon):
    return panel([size, size], ("bg", image("slot")), ("img", bimage(i, [icon, icon], layer=2)), i=i)


# ---------------------------------------------------------------- full window
def title_label(prefixes, **kw):
    expr = "#title_text"
    for p in prefixes:
        expr = f"({expr} - '{p}')"
    e = label("#sl_title", 1.0, ICE, ten=True, layer=3, **kw)
    e["bindings"] = [{"binding_name": "#title_text"}, view(expr, "#sl_title")]
    return e


LAYOUTS = ["profile", "quest", "list", "vault", "army", "troops", "shadow"]


def close():
    return panel([18, 22], ("btn", press(0, "danger", size=[18, 18])), ("x", image("close", [9, 9], layer=3)), i=0)


def at_right(h, content):
    """Puts an indexed panel at the right edge. Indexed panels only work as direct children of a stack panel (see check())."""
    return row(["100%", h], gap("fill"), ("right", content))


def screen():
    header = row(["100%", 22],
                 ("hunter", panel([124, 22], ("txt", btext(6, 0.75, "top_left", offset=[1, 2])),
                                  ("bar", bimage(6, ["100%", 5], "bottom_left", offset=[0, -3], layer=2)), i=6)),
                 gap(6),
                 ("title", panel(["fill", 22], ("bg", image("plate")), ("t", title_label([f"sl:{x}|" for x in LAYOUTS])))),
                 gap(6),
                 ("right", panel([124, 22], ("sys", label("THE SYSTEM", 0.8, DIM, "left_middle", ten=True, offset=[26, 0])),
                                 ("icon", image("icons/alert", [13, 13], "left_middle", offset=[9, 0], layer=2)),
                                 ("close", at_right(22, close())))))
    tabs = []
    for i in range(1, 6):
        if i > 1:
            tabs.append(gap(2))
        tabs.append((f"tab{i}", panel(["fill" if i == 5 else 74, 17], ("btn", press(i, "tab")), ("active", bimage(i, layer=2)), ("txt", btext(i, 0.85)), i=i)))
    contents = [(f"{x}@sl_ui.{x}_content", {"bindings": [{"binding_name": "#title_text"}, view(has(f"sl:{x}|", "#title_text"), "#visible")]}) for x in LAYOUTS]
    return panel([W, H], ("bg", image("window", ["100% + 4px", "100% + 4px"], layer=1)),
                 ("body", col(["100% - 14px", "100% - 14px"], ("header", header), gap(h=3), ("tabs", row(["100%", 17], *tabs)), gap(h=3),
                              ("content", panel(["100%", "fill"], *contents)), layer=2)))


# ---------------------------------------------------------------- layouts
def profile():
    stat = lambda i, icon: (f"s{i}", panel(["100%", 18], ("btn", press(i)), ("ic", image("icons/" + icon, [12, 12], "left_middle", offset=[5, 0], layer=3)),
                                           ("txt", btext(i, 1.0, "left_middle", offset=[22, 0])),
                                           ("plus", bimage(i, [10, 10], "right_middle", offset=[-6, 0], layer=3)), i=i))
    rows = []
    for i, ic in enumerate(("str", "agi", "vit", "int", "per")):
        rows += [stat(7 + i, ic), gap(h=2)]
    left = panel([118, "100%"], ("bg", image("panel", layer=0)),
                 ("doll", panel(["100%", "100%"], ("player", {"type": "custom", "renderer": "live_player_renderer", "size": [54, 92], "offset": [0, -22],
                                                              "property_bag": {"#look_at_cursor": True}, "layer": 1}), layer=2)),
                 ("rank", col([26, 26], panel([26, 26], ("img", bimage(17, layer=4)), i=17), anchor_from="top_left", anchor_to="top_left", offset=[5, 5])),
                 ("in", col(["100% - 8px", "100% - 8px"], gap(h="fill"), ("hp", bar(12)), gap(h=2), ("mp", bar(13)), gap(h=2), ("ft", bar(14)), layer=5)))
    mid = glass([124, "100%"], ("h", section("STATS")), gap(h=3), *rows, gap(h="fill"), ("add", button(15, ["100%", 18], "primary", 0.85)))
    right = glass(["fill", "100%"], ("h", section("STATUS")), gap(h=3), body(0.75), gap(h=3), ("set", button(16, ["100%", 18], scale=0.85)))
    return row(["100%", "100%"], ("left", left), gap(3), ("mid", mid), gap(3), ("right", right))


def quest():
    rows = []
    for n in range(4):
        rows += [(f"q{n}", panel(["100%", 16],
                                 ("main", row(["100%", 16], panel([17, 16], ("box", bimage(12 + n, [12, 12], "left_middle", layer=2)), i=12 + n),
                                              panel(["fill", 16], ("txt", btext(8 + n, 0.75, "top_left")), ("bar", bimage(8 + n, ["100%", 5], "bottom_right", offset=[0, -1], layer=2)), i=8 + n))),
                                 ("num", at_right(16, panel([60, 16], ("t", btext(16 + n, 0.75, "top_right")), i=16 + n))))), gap(h=2)]
    left = glass(["53%", "100%"],
                 ("title", panel(["100%", 16], ("bg", image("plate", ["100% + 2px", 18])), ("t", btext(7, 0.75)), i=7)), gap(h=4),
                 *rows, gap(h=1), body(0.7), gap(h=2), ("claim", button(20, ["100%", 18], "primary", 0.9)))
    return row(["100%", "100%"], ("left", left), gap(3), ("right", glass(["fill", "100%"], ("h", section("MENU")), gap(h=3), options())))


def listing():
    return row(["100%", "100%"], ("left", glass(["53%", "100%"], ("h", section("INFO")), gap(h=3), body(0.8))), gap(3),
               ("right", glass(["fill", "100%"], ("h", section("OPTIONS")), gap(h=3), options())))


def pager(h):
    return row(["100%", h], ("prev", button(10, [40, h], scale=1.0)), gap(2), ("page", panel(["fill", h], ("txt", btext(11, 0.85)), i=11)), gap(2), ("next", button(12, [40, h], scale=1.0)))


def vault():
    sub = lambda i, w, tex="tab": (f"t{i}", panel([w, 17], ("btn", press(i, tex)), ("active", bimage(i, layer=2)), ("txt", btext(i, 0.8)), i=i))
    left = col([180, "100%"], ("sub", row(["100%", 17], sub(7, 74), gap(2), sub(8, 58), gap(2), sub(65, "fill", "gold"))), gap(h=4),
               ("grid", grid(20, 9, 5)), gap(h=5), ("pager", pager(18)))
    right = glass(["fill", "100%"], ("cap", heading(9)), gap(h=3),
                  ("info", row(["100%", "fill"], ("pic", col([28, "100%"], ("p", picture(19, 28, 22)))), gap(4),
                               ("text", col(["fill", "100%"], body(0.8))))), gap(h=2),
                  ("a16", button(16, ["100%", 17], "primary")), gap(h=2),
                  ("r2", row(["100%", 17], button(17, ["50% - 1px", 17]), gap(2), button(18, ["fill", 17], "danger"))), gap(h=2),
                  ("r3", row(["100%", 17], button(13, ["40%", 17], scale=0.7), gap(2), button(14, ["28%", 17], scale=0.7), gap(2), button(15, ["fill", 17], scale=0.7))))
    return row(["100%", "100%"], ("left", left), gap(4), ("right", right))


def cardbox(i, w, h, pic, scale=0.62):
    return (f"c{i}", panel([w, h], ("btn", press(i, "card", down="card_hover")),
                           ("sel", {**image("card_sel", layer=2), "collection_index": i, "bindings": [bind("#form_button_text"), view(has("*"), "#visible")]}),
                           ("img", bimage(i, [pic, pic], "top_middle", offset=[0, 4], layer=3)),
                           ("txt", btext(i, scale, "bottom_middle", ["*"], offset=[0, -3], text_alignment="center")), i=i))


def cards():
    rows = []
    for r in range(2):
        c = []
        for k in range(4):
            if k:
                c.append(gap(2))
            c.append(cardbox(20 + r * 4 + k, 47, 47, 24))
        rows.append(row([194, 47], *c))
    return col([194, 96], rows[0], gap(h=2), rows[1])


def army(extra=False):
    left = col([194, "100%"], ("head", heading(7)), gap(h=2), ("cards", cards()), gap(h=2),
               ("pager", row(["100%", 15], ("prev", button(10, [40, 15], scale=1.0)), gap(2), ("page", panel(["fill", 15], ("txt", btext(11, 0.85)), i=11)), gap(2), ("next", button(12, [40, 15], scale=1.0)))),
               gap(h=2), ("acts", row(["100%", 17], button(13, [66, 17]), gap(2), button(14, [56, 17]), gap(2), button(15, ["fill", 17]))))
    right = glass(["fill", "100%"], ("name", heading(9)), gap(h=3),
                  ("top", row(["100%", 32], ("pic", picture(19, 32, 28)), gap(4), ("bars", col(["fill", 32], bar(28), gap(h=4), bar(29))))), gap(h=3),
                  body(0.75), gap(h=2),
                  ("r1", row(["100%", 17], button(33, ["56%", 17], "primary", 0.75), gap(2), button(34, ["fill", 17], scale=0.75))), gap(h=2),
                  *([] if not extra else [("r2", row(["100%", 17], button(35, ["56%", 17], scale=0.75), gap(2), button(36, ["fill", 17], scale=0.75))), gap(h=2)]),
                  ("a32", button(32, ["100%", 17], scale=0.75)))
    return row(["100%", "100%"], ("left", left), gap(4), ("right", right))


def shadow():
    left = glass([116, "100%"], ("name", heading(9)), gap(h=2),
                 ("top", row(["100%", 32], ("pic", picture(19, 32, 28)), gap(3), ("bars", col(["fill", 32], bar(28, scale=0.7), gap(h=4), bar(29, scale=0.7))))), gap(h=3),
                 body(0.7), gap(h=2),
                 ("r1", row(["100%", 16], button(16, ["35%", 16], "primary", 0.7), gap(2), button(17, ["28%", 16], scale=0.7), gap(2), button(18, ["fill", 16], scale=0.7))), gap(h=2),
                 ("r2", row(["100%", 16], button(7, ["29%", 16], scale=0.7), gap(2), button(30, ["36%", 16], scale=0.7), gap(2), button(31, ["fill", 16], "danger", 0.7))), pad=3)
    names = [("HELMET", "CHEST", "AXE"), ("LEGS", "BOOTS", "PICK"), ("WEAPON", "SHIELD", "SHOVEL"), ("FOOD", "TOTEM", "HOE")]
    idx = [(33, 34, 82), (35, 36, 83), (37, 38, 84), (76, 77, 85)]
    gear = []
    for ids, ns in zip(idx, names):
        gear += [row([62, 20], *[x for k, i in enumerate(ids) for x in ([gap(1)] if k else []) + [(f"g{i}", slot(i, 20, 16))]]),
                 row([62, 9], *[panel([20.6, 9], label(n, 0.45, ICE)) for n in ns])]
    mid = glass([68, "100%"], ("h", section("GEAR")), gap(h=1), *gear, pad=3)
    right = glass(["fill", "100%"], ("h", section("INVENTORY")), gap(h=2), ("grid", grid(40, 9, 4)), gap(h=2),
                  ("r1", row(["100%", 15], button(78, ["56%", 15], scale=0.7), gap(2), button(79, ["fill", 15], scale=0.7))), gap(h=1),
                  ("r2", row(["100%", 15], button(81, ["44%", 15], "primary", 0.7), gap(2), button(80, ["fill", 15], "gold", 0.7))), gap(h=1), ("hint", panel(["100%", "fill"], ("t", btext(39, 0.6, "left_middle")), i=39)), pad=3)
    return row(["100%", "100%"], ("left", left), gap(2), ("mid", mid), gap(2), ("right", right))


# ---------------------------------------------------------------- small windows
def notice_head(prefix, closer):
    return panel(["100%", 22], ("bg", image("plate", ["100% - 48px", 22])), ("ic", image("icons/alert", [14, 14], "left_middle", offset=[4, 0], layer=2)),
                 ("t", title_label([prefix])), ("x", at_right(22, closer)))


def popup():
    n, sc = body()
    return panel([250, 196], ("bg", image("window", ["100% + 4px", "100% + 4px"], layer=1)),
                 ("body", col(["100% - 16px", "100% - 16px"], ("head", notice_head("slp:", close())), gap(h=5),
                              ("box", glass(["100%", "fill"], (n, {**sc, "$scrolling_content": "sl_ui.popup_scroll"}))), layer=2)))


def quick():
    c = []
    for i in range(1, 5):
        if i > 1:
            c.append(gap(4))
        c.append(cardbox(i, 66, 66, 34, 0.7))
    return panel([292, 132], ("bg", image("window", ["100% + 4px", "100% + 4px"], layer=1)),
                 ("body", col([276, "100% - 16px"], ("head", notice_head("slq:", close())), gap(h=6), ("cards", row(["100%", 66], *c)), gap(h=5), ("mp", bar(5, 15, 0.8)), layer=2)))


def modal():
    exit_ = panel([18, 22], ("btn", press(None, "danger", target="button.menu_exit", size=[18, 18])), ("x", image("close", [9, 9], layer=3)))
    n, sc = body()
    submit = label("#submit_text", 0.95, layer=3)
    submit["bindings"] = [{"binding_name": "#submit_text"}]
    # The dropdown list opens inside the control called "inside_header_panel" (vanilla name).
    return panel([250, 206], ("bg", image("window", ["100% + 4px", "100% + 4px"], layer=1)),
                 ("body", col(["100% - 16px", "100% - 16px"], ("head", notice_head("slm:", exit_)), gap(h=4),
                              ("box", panel(["100%", "fill"], ("bg", image("panel")),
                                            ("inside_header_panel", panel(["100% - 8px", "100% - 8px"],
                                                                          (n, {**sc, "size": ["100%", "100%"], "$scrolling_content": "sl_ui.modal_scroll"}), layer=2)), layer=2)),
                              gap(h=4), ("ok", panel(["100%", 20], ("btn", press(None, "primary", target="button.submit_custom_form")), ("t", submit))), layer=2)))


def modal_parts():
    def tex(name, **kw):
        return {"type": "image", "texture": T + name, **kw}
    skin = {"$default_texture": T + "btn", "$hover_texture": T + "btn_hover", "$pressed_texture": T + "btn_hover", "$pressed_no_hover_texture": T + "btn_pressed",
            "$default_border_visible": False, "$hover_border_visible": False,
            "$default_text_color": WHITE, "$hover_text_color": WHITE, "$default_checked_text_color": WHITE, "$hover_checked_text_color": WHITE,
            "$dropdown_background_control": "sl_ui.m_drop_bg", "$default_chevron": T + "icons/drop", "$default_chevron_hover": T + "icons/drop", "$default_chevron_nohover": T + "icons/drop"}
    tog = {"type": "image", "size": [30, 16], "anchor_from": "top_left", "anchor_to": "top_left"}
    return {
        "m_drop_bg": tex("list_bg", layer=1),
        "m_dropdown@server_form.custom_dropdown": skin,
        "m_tg_on": {**tog, "texture": T + "toggle_on"}, "m_tg_off": {**tog, "texture": T + "toggle_off"},
        "m_tg_on_h": {**tog, "texture": T + "toggle_on_hover"}, "m_tg_off_h": {**tog, "texture": T + "toggle_off_hover"},
        "m_toggle_control@settings_common.option_toggle_control": {
            "$unchecked_control": "sl_ui.m_tg_off", "$checked_control": "sl_ui.m_tg_on",
            "$unchecked_hover_control": "sl_ui.m_tg_off_h", "$checked_hover_control": "sl_ui.m_tg_on_h"},
        "m_toggle@server_form.custom_toggle": {"$control_name": "sl_ui.m_toggle_control"},
        "m_knob": tex("knob", layer=2), "m_knob_h": tex("knob_hover", layer=2),
        "m_track": tex("track"), "m_track_fill": tex("track_fill"),
        "m_slider@server_form.custom_slider": {
            "$slider_box_layout": "sl_ui.m_knob", "$slider_box_hover_layout": "sl_ui.m_knob_h", "$slider_box_indent_layout": "sl_ui.m_knob_h",
            "$background_control": "sl_ui.m_track", "$progress_control": "sl_ui.m_track_fill"},
        "m_edit_bg": tex("slot"), "m_edit_bg_h": tex("slot_hover"),
        "m_input_control@settings_common.option_text_edit_control": {"$text_background_default": "sl_ui.m_edit_bg", "$text_background_hover": "sl_ui.m_edit_bg_h"},
        "m_input@server_form.custom_input": {"$control_name": "sl_ui.m_input_control"},
        "modal_scroll": {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "anchor_from": "top_left", "anchor_to": "top_left",
            "factory": {"name": "buttons", "control_ids": {
                "label": "@server_form.custom_label", "toggle": "@sl_ui.m_toggle", "slider": "@sl_ui.m_slider", "step_slider": "@server_form.custom_step_slider",
                "dropdown": "@sl_ui.m_dropdown", "input": "@sl_ui.m_input", "header": "@server_form.custom_header", "divider": "@settings_common.option_group_section_divider"}},
            "collection_name": "custom_form",
            "bindings": [{"binding_name": "#custom_form_length", "binding_name_override": "#collection_length"}]},
    }


def text_block(scale):
    e = label("#form_text", scale, size=["100%", "default"])
    e["bindings"] = [{"binding_name": "#form_text"}]
    return e


def option_list(item):
    return {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "collection_name": COL,
            "factory": {"name": "buttons", "control_ids": {"button": f"sl_ui.{item}"}},
            "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}]}


def option_item(h, icon, scale):
    txt = btext(None, scale, "left_middle", ["sl:l|"], size=[f"100% - {icon + 16}px", "default"], offset=[icon + 11, 0])
    return {"type": "panel", "size": ["100%", h + 2], "bindings": [bind("#form_button_text"), view(has("sl:l|"), "#visible")],
            "controls": [{"inner": anchor({"type": "panel", "size": ["100%", h], "controls": [
                {"btn": press(None)}, {"icon": bimage(None, [icon, icon], "left_middle", offset=[5, 0], layer=3)}, {"txt": txt}]}, "top_middle")}]}


def sl_ui():
    ui = {"namespace": "sl_ui", "screen": screen(), "popup": popup(), "quick": quick(), "modal": modal(),
          "profile_content": profile(), "quest_content": quest(), "list_content": listing(), "vault_content": vault(), "army_content": army(), "troops_content": army(True), "shadow_content": shadow(),
          "option": option_item(20, 13, 0.85), "option_big": option_item(24, 16, 0.9), "option_list": option_list("option"), "option_big_list": option_list("option_big"),
          "popup_scroll": {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "collection_name": COL,
                           "controls": [{"text": text_block(0.9)}, {"gap": gap(h=5)}, {"list@sl_ui.option_big_list": {}}]}}
    for s in BODY_SCALES:
        ui[f"body_{round(s * 100)}"] = {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "controls": [{"text": text_block(s)}]}
    ui.update(modal_parts())
    return ui


def check(ui):
    """The game only fills texts, icons and clicks of element N if its panel (collection_index N) is a direct
    child of a stack panel with the collection name. Deeper panels stay empty, so refuse to build them."""
    def walk(e, parent, home, path):
        i = e.get("collection_index")
        if i is not None:
            if parent and parent.get("type") == "stack_panel" and parent.get("collection_name") == COL:
                home = (e, i)
            assert home and home[1] == i and (home[0] is e or home[0] is parent), f"{path}: element {i} would stay empty in the game"
        for c in e.get("controls", []):
            for k, v in c.items():
                walk(v, e, home, f"{path}/{k}")
    for k, v in ui.items():
        if isinstance(v, dict):
            walk(v, None, None, k)
    return ui


# ---------------------------------------------------------------- server_form.json
def server_form():
    vis = lambda expr: [{"binding_name": "#title_text"}, view(expr, "#visible")]

    def vanilla(child, *prefixes):
        expr = "#title_text"
        for p in prefixes:
            expr = f"({expr} - '{p}')"
        return {"type": "panel", "size": [225, 200], "bindings": vis(f"({expr} = #title_text)"), "controls": [{"form@common_dialogs.main_panel_no_buttons": {
            "$title_panel": "common_dialogs.standard_title_label", "$title_size": ["100% - 15px", 10], "$title_max_size": ["100% - 15px", 10], "size": [225, 200],
            "$text_name": "#title_text", "$title_text_binding_type": "none", "$child_control": child, "layer": 2}}]}

    def root(*c):
        return {"type": "panel", "size": [W, H], "controls": list(c)}
    return {
        "namespace": "server_form",
        # Pressing a button always closes a form and the script opens the next one: without the
        # vanilla slide and fade (0.4 s out + 0.4 s in) that is only a short blink.
        "third_party_server_screen@common.base_screen": {
            "$screen_content": "server_form.main_screen_content", "$screen_animations": [], "$background_animations": [],
            "button_mappings": [{"from_button_id": "button.menu_cancel", "to_button_id": "button.menu_exit", "mapping_type": "global"}]},
        "long_form": root({"vanilla": vanilla("server_form.long_form_panel", "sl:", "slp:", "slq:")},
                          {"sl_system@sl_ui.screen": {"bindings": vis(has("sl:", "#title_text"))}},
                          {"sl_popup@sl_ui.popup": {"bindings": vis(has("slp:", "#title_text"))}},
                          {"sl_quick@sl_ui.quick": {"bindings": vis(has("slq:", "#title_text"))}}),
        "custom_form": root({"vanilla": vanilla("server_form.custom_form_panel", "slm:")},
                            {"sl_modal@sl_ui.modal": {"bindings": vis(has("slm:", "#title_text"))}}),
    }


# ---------------------------------------------------------------- hud_screen.json
# Action bar text "sl:h|h07m20x03f00" + fixed-width ASCII fields (see scripts/ui/hud.js).
HUD_TAG = "sl:h|"
HUD_FIELDS = [("h", 3), ("m", 3), ("x", 3), ("f", 3), ("hp", 13), ("mp", 13), ("lo", 3), ("le", 4), ("xp", 8), ("ft", 8)]


def cut(field):
    """JSON UI expression for one fixed-width field: (first b bytes) - (first a bytes)."""
    a = len(HUD_TAG)
    for n, w in HUD_FIELDS:
        if n == field:
            return f"(('%.{a + w}s' * $atext) - ('%.{a}s' * $atext))"
        a += w
    raise KeyError(field)


def hud():
    def htext(field, scale, color, at, **kw):
        return {**label("$t", scale, color, at, layer=4, localize=False, **kw), "$t": cut(field)}

    def hbar(field, w, h, at, offset):
        return {**anchor({"type": "image", "size": [w, h], "offset": offset, "layer": 3}, at), "$tex": f"('{T}hud/' + {cut(field)})", "texture": "$tex"}

    plate = {"type": "panel", "size": [192, 28], "offset": [0, "50% - 72px"], "$is_hud": has(HUD_TAG, "$atext"), "visible": "$is_hud", "controls": [
        {"bg_l": image("hud_plate", [87, 24], "left_middle", layer=1)}, {"bg_r": image("hud_plate", [87, 24], "right_middle", layer=1)},
        {"hp_t": htext("hp", 0.65, [1.0, 0.72, 0.74], "top_left", offset=[6, 5])}, {"xp_t": htext("xp", 0.55, [1.0, 0.9, 0.5], "top_right", offset=[-111, 6])},
        {"hp_b": hbar("h", 74, 5, "top_left", [6, 13])}, {"xp_b": hbar("x", 74, 3, "top_left", [6, 19])},
        {"mp_t": htext("mp", 0.65, [0.66, 0.85, 1.0], "top_left", offset=[112, 5])}, {"ft_t": htext("ft", 0.55, [1.0, 0.76, 0.48], "top_right", offset=[-5, 6])},
        {"mp_b": hbar("m", 74, 5, "top_right", [-6, 13])}, {"ft_b": hbar("f", 74, 3, "top_right", [-6, 19])},
        {"lv_bg": image("level", [32, 32], layer=5)}, {"lv_odd": {**htext("lo", 0.9, WHITE, None, offset=[0, 2]), "layer": 7}},
        {"lv_even": {**htext("le", 0.9, WHITE, None, offset=[0, 2]), "layer": 7}},
        {"lv_t": label("LV", 0.5, CYAN, layer=7, offset=[0, -6])},
    ]}
    toast = {"type": "image", "size": ["100%c + 20px", "100%c + 8px"], "offset": [0, "50% - 72px"], "texture": T + "hud_plate",
             "$is_msg": f"(($atext - '{HUD_TAG}') = $atext)", "visible": "$is_msg", "controls": [
                 {"text": label("$actionbar_text", 1.0, "$tool_tip_text", "center", layer=31, localize=False, enable_profanity_filter=True)}]}
    # "$actionbar_text" is hard-coded by the game and has to be copied before it can be used in expressions.
    actionbar = {"type": "panel", "size": ["100%", "100%"], "offset": [0, 0], "alpha": "@hud.anim_actionbar_text_alpha_out", "propagate_alpha": True,
                 "$atext": "$actionbar_text", "controls": [{"sl_hud": plate}, {"message": toast}]}

    g = lambda n, o=None: {"binding_name": n, "binding_type": "global", **({"binding_name_override": o} if o else {})}
    TAG = "sl:n|"
    title = label("#sl_title", 1.0, ICE, ten=True, layer=32, localize=False, text_alignment="center", size=["100%", "default"], font_size="large")
    title["bindings"] = [g("#hud_title_text_string"), view(f"(#hud_title_text_string - '{TAG}')", "#sl_title")]
    sub = label("#text", 0.9, ICE, layer=32, localize=False, text_alignment="center", size=["100%", "default"])
    sub["bindings"] = [g("#hud_subtitle_text_string", "#text")]
    notice = {"type": "image", "texture": T + "window", "size": [250, "100%c + 24px"], "layer": 29, "offset": [0, "-24%"], "bindings": [g("#hud_title_text_string"), view(has(TAG, "#hud_title_text_string"), "#visible")],
              "controls": [{"in": {"type": "stack_panel", "orientation": "vertical", "size": ["100% - 28px", "100%c"], "layer": 30, "controls": [
                               {"head": {"type": "panel", "size": ["100%", 18], "controls": [
                                   {"plate": image("plate", [122, 18], layer=1)}, {"ic": image("icons/alert", [11, 11], offset=[-46, 0], layer=2)},
                                   {"t": label("NOTIFICATION", 0.8, ICE, ten=True, layer=2, offset=[7, 0])}]}},
                               {"g": gap(h=6)}, {"title": title}, {"g2": gap(h=3)}, {"line": image("line_mid", ["100%", 1], layer=1)}, {"g3": gap(h=4)}, {"sub": sub}]}}]}
    # Vanilla titles (other packs, commands) keep the vanilla look.
    vbg = lambda size, alpha, **kw: {"type": "image", "size": size, "texture": "textures/ui/hud_tip_text_background", "alpha": alpha, **kw}

    def vtext(binding, size, offset, **kw):
        return {"type": "label", "anchor_from": "top_middle", "anchor_to": "top_middle", "color": "$title_command_text_color", "enable_profanity_filter": True, "text": "#text",
                "layer": 31, "localize": False, "font_size": size, "text_alignment": "center", "offset": offset, "shadow": "$show_shadow",
                "variables": [{"requires": "(not $title_shadow)", "$show_shadow": False}, {"requires": "$title_shadow", "$show_shadow": True}, *kw.pop("extra", [])],
                "bindings": [g(binding, "#text")], **kw}
    first, late = "$subtitle_initially_visible", "(not $subtitle_initially_visible)"
    vanilla = {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], "offset": [0, -19],
               "bindings": [g("#hud_title_text_string"), view(f"((#hud_title_text_string - '{TAG}') = #hud_title_text_string)", "#visible")],
               "controls": [
                   {"title_frame": {"type": "panel", "size": ["100%", "100%cm"], "controls": [
                       {"title_background": vbg(["100%sm + 30px", "100%sm + 6px"], "@hud.anim_title_background_alpha_in")},
                       {"title": vtext("#hud_title_text_string", "extra_large", [0, 6])}]}},
                   {"subtitle_frame": {"type": "panel", "size": ["100%", "100%cm"], "controls": [
                       {"subtitle_background": vbg(["100%sm + 20px", "100%sm + 5px"], "$subtitle_bg", offset=[0, 16], variables=[
                           {"requires": first, "$subtitle_bg": "@hud.anim_title_background_alpha_in"}, {"requires": late, "$subtitle_bg": "@hud.anim_subtitle_background_alpha_in"}])},
                       {"subtitle": vtext("#hud_subtitle_text_string", "large", [1, 19], alpha="$anim_type", extra=[
                           {"requires": first, "$anim_type": 1.0}, {"requires": late, "$anim_type": "@hud.anim_subtitle_text_alpha_in"}])}]}}]}
    titles = {"type": "panel", "size": ["100%", "100%"], "offset": [0, 0], "layer": 1, "alpha": "@hud.anim_title_text_alpha_in", "propagate_alpha": True,
              "controls": [{"vanilla": vanilla}, {"sl_notice": notice}]}
    return {"namespace": "hud", "hud_actionbar_text": actionbar, "hud_title_text": titles}


if __name__ == "__main__":
    for name, data in (("sl_ui", check(sl_ui())), ("server_form", server_form()), ("hud_screen", hud())):
        p = os.path.join(RP, "ui", name + ".json")
        with open(p, "w") as f:
            json.dump(data, f, separators=(",", ":"))
        print(f"{name}.json {os.path.getsize(p) // 1024} KB")
