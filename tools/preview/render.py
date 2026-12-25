#!/usr/bin/env python3
"""Small JSON UI renderer: lays out the generated ui/*.json with the forms recorded by dump.mjs.
Usage: render.py forms.json outdir [--font minecraft.woff] [--samples bedrock-samples/resource_pack] [name...]
It also reports text that leaves its box, unknown textures and unresolved controls."""
import argparse, json, os, re, sys
from PIL import Image, ImageDraw, ImageFont

ap = argparse.ArgumentParser()
ap.add_argument("forms"); ap.add_argument("out"); ap.add_argument("names", nargs="*")
ap.add_argument("--font", required=True); ap.add_argument("--samples", default=""); ap.add_argument("--zoom", type=int, default=3)
A = ap.parse_args()
Z = A.zoom
RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "SoloLeveling_RP")
UI = {}
for f in ("sl_ui", "server_form", "hud_screen"):
    j = json.load(open(f"{RP}/ui/{f}.json"))
    ns = j.pop("namespace")
    for k, v in j.items():
        n, _, b = k.partition("@")
        UI[f"{ns}.{n}"] = (v, b)
COLORS = {"0": "000000", "1": "0000AA", "2": "00AA00", "3": "00AAAA", "4": "AA0000", "5": "AA00AA", "6": "FFAA00", "7": "C6C6C6", "8": "555555", "9": "5555FF",
          "a": "55FF55", "b": "55FFFF", "c": "FF5555", "d": "FF55FF", "e": "FFFF55", "f": "FFFFFF"}
ADV = {**{c: 2 for c in "!',.:;i|"}, **{c: 3 for c in "l`"}, **{c: 4 for c in 'It[] "()*{}<>'}, **{c: 5 for c in "fk"}, "@": 7, "~": 7, " ": 4}
warnings = set()
warn = lambda w: warnings.add(f"{SHOT}: {w}")
_font = {}


def font(px):
    px = max(4, px)
    if px not in _font:
        _font[px] = ImageFont.truetype(A.font, px)
    return _font[px]


def adv(ch, ten, bold):
    return (8 if ch.isupper() or ch.isdigit() else ADV.get(ch, 6) + 1) if ten else ADV.get(ch, 6) + (1 if bold else 0)


def runs(text, color):
    """[(char, color, bold)]"""
    out, c, b, i = [], color, False, 0
    while i < len(text):
        if text[i] == "§" and i + 1 < len(text):
            k = text[i + 1]
            if k in COLORS: c = tuple(int(COLORS[k][n:n + 2], 16) for n in (0, 2, 4))
            elif k == "l": b = True
            elif k == "r": c, b = color, False
            i += 2; continue
        out.append((text[i], c, b)); i += 1
    return out


def wrap(rs, width, scale, ten):
    lines, line, w, last = [], [], 0, -1
    for r in rs:
        if r[0] == "\n":
            lines.append(line); line, w, last = [], 0, -1; continue
        a = adv(r[0], ten, r[2]) * scale
        if width is not None and w + a > width + .01 and line:
            if last >= 0 and r[0] != " ":
                rest = line[last + 1:]; lines.append(line[:last]); line = rest
            else:
                lines.append(line); line = []
            w = sum(adv(x[0], ten, x[2]) * scale for x in line); last = -1
            if r[0] == " " and not line: continue
        if r[0] == " ": last = len(line)
        line.append(r); w += a
    lines.append(line)
    return lines, max([sum(adv(x[0], ten, x[2]) * scale for x in l) for l in lines] or [0])


# ------------------------------------------------------------ expressions (bindings and variables)
TOK = re.compile(r"\s*(?:('(?:[^'])*')|([#$][\w]+)|(\d+)|(and|or|not)\b|([()=+\-*]))")


def ev(expr, env):
    toks = [m.group(m.lastindex) for m in TOK.finditer(expr)]
    pos = [0]

    def peek(): return toks[pos[0]] if pos[0] < len(toks) else None
    def nxt(): pos[0] += 1; return toks[pos[0] - 1]
    def atom():
        t = nxt()
        if t == "(":
            v = orx()
            assert nxt() == ")", expr
            return v
        if t == "not": return not atom()
        if t[0] == "'": return t[1:-1]
        if t[0] in "#$":
            if t not in env: raise KeyError(f"{t} in {expr}")
            return env[t]
        return int(t)
    def mul():
        v = atom()
        while peek() == "*":
            nxt(); s = atom()
            n = int(re.fullmatch(r"%\.(\d+)s", v).group(1)); v = s.encode()[:n].decode(errors="ignore")
        return v
    def add():
        v = mul()
        while peek() in ("+", "-"):
            op, r = nxt(), mul()
            v = v + r if op == "+" else (v.replace(r, "") if r else v)
        return v
    def eq():
        v = add()
        while peek() == "=": nxt(); v = v == add()
        return v
    def andx():
        v = eq()
        while peek() == "and": nxt(); r = eq(); v = v and r
        return v
    def orx():
        v = andx()
        while peek() == "or": nxt(); r = andx(); v = v or r
        return v
    return orx()


# ------------------------------------------------------------ controls
class C:
    pass


def resolve(name, d):
    """Merge a control with its base (name@base)."""
    n, _, b = name.partition("@")
    d = dict(d)
    while b:
        if b.startswith("$") or b not in UI:
            return n, d, b
        base, b2 = UI[b]
        d = {**base, **d}; b = b2
    return n, d, None


def build(name, d, G, index=None, env=None):
    n, d, ext = resolve(name, d)
    c = C(); c.name, c.d, c.ext, c.kids = n, d, ext, []
    env = dict(env or {})
    for k, v in d.items():
        if k.startswith("$"):
            env[k] = ev(v, env) if isinstance(v, str) and v.startswith("(") else env.get(v, v) if isinstance(v, str) and v.startswith("$") else v
    val = lambda v: env.get(v, v) if isinstance(v, str) and v.startswith("$") else v
    index = d.get("collection_index", index)
    c.type = d.get("type", "panel"); c.p = {}
    btn = G["buttons"][index] if index is not None and index < len(G["buttons"]) else None
    if index is not None and btn is None and "collection_index" in d: warn(f"form has no button {index} ({n})")
    for b in d.get("bindings", []):
        if b.get("binding_type") == "view":
            c.p[b["target_property_name"]] = ev(b["source_property_name"], {**G["global"], **c.p, **env})
        elif b.get("binding_type") == "collection":
            if btn: c.p[b.get("binding_name_override", b["binding_name"])] = btn["text"] if b["binding_name"] == "#form_button_text" else btn["icon"]
        elif b.get("binding_name") in G["global"]:
            c.p[b.get("binding_name_override", b["binding_name"])] = G["global"][b["binding_name"]]
        elif b.get("binding_name"):
            pass
    vis = c.p.get("#visible", val(d.get("visible", True)))
    c.visible = bool(vis)
    if not c.visible: return c
    t = val(d.get("text"))
    c.text = c.p.get(t, "" if isinstance(t, str) and t.startswith("#") else t) if t is not None else None
    c.tex = c.p.get("#texture", val(d.get("texture")))
    if ext == "common.scrolling_panel":
        c.type = "scroll"; c.kids = [build("content@" + d["$scrolling_content"], {}, G, index, env)]; return c
    if d.get("factory"):
        ids = d["factory"]["control_ids"]
        if d.get("collection_name") == "custom_form":
            c.kids = [modal_item(x) for x in G["items"]]
        else:
            c.kids = [build("b@" + ids["button"].lstrip("@"), {}, G, i, env) for i in range(len(G["buttons"]))]
    for e in d.get("controls", []):
        for k, v in e.items():
            if c.type == "button" and k in ("hover", "pressed"): continue
            c.kids.append(build(k, v, G, index, env))
    return c


def raw(type_, size, **kw):
    c = C(); c.name, c.type, c.d, c.kids, c.visible, c.ext, c.p = kw.pop("name", type_), type_, {"type": type_, "size": size}, kw.pop("kids", []), True, None, {}
    c.text, c.tex = kw.pop("text", None), kw.pop("tex", None); c.d.update(kw); return c


def modal_item(x):
    """Approximation of the vanilla option controls with the System textures."""
    T = "textures/sl/ui/"
    lab = lambda t: raw("label", ["100%", "default"], text=t, name="lbl")
    if x["k"] == "toggle":
        return raw("stack_panel", ["100%", 28], kids=[lab(x["l"]), raw("image", [30, 16], tex=T + ("toggle_on" if x["v"] else "toggle_off"), anchor_from="top_left", anchor_to="top_left")])
    if x["k"] == "slider":
        f = (x["v"] - x["a"]) / max(1, x["b"] - x["a"])
        return raw("stack_panel", ["100%", "100%c"], kids=[lab(f"{x['l']}: {x['v']}"), raw("panel", ["100%", 18], kids=[raw("image", ["100% - 8px", 10], tex=T + "track"),
                   raw("image", [f"{max(1, round(f * 96))}%", 8], tex=T + "track_fill", anchor_from="left_middle", anchor_to="left_middle", offset=[5, 0]),
                   raw("image", [10, 16], tex=T + "knob", anchor_from="left_middle", anchor_to="left_middle", offset=[max(0, f * 200), 0])])])
    val = x["o"][x["v"]] if x["k"] == "dropdown" else x["v"] or "§7" + x["p"]
    kids = [raw("image", ["100%", "100%"], tex=T + ("btn" if x["k"] == "dropdown" else "slot")), raw("label", ["100% - 24px", "default"], text=val, anchor_from="left_middle", anchor_to="left_middle", offset=[8, 0], name="val")]
    if x["k"] == "dropdown": kids.append(raw("image", [8, 8], tex=T + "icons/drop", anchor_from="right_middle", anchor_to="right_middle", offset=[-8, 0]))
    return raw("stack_panel", ["100%", "100%c"], kids=[lab(x["l"]), raw("panel", ["100%", 30], kids=kids), raw("panel", ["100%", 4])])


def length(s, parent):
    """'100% - 4px' -> number; returns None for content sizes."""
    if isinstance(s, (int, float)): return s
    if s == "default" or "%c" in s: return None
    t = 0
    for sign, n, u in re.findall(r"([+-]?)\s*([\d.]+)(%|px|)", s):
        v = float(n) * (parent / 100 if u == "%" else 1)
        t += -v if sign == "-" else v
    return t


def extra(s):
    return sum((-1 if a == "-" else 1) * float(b) for a, b in re.findall(r"([+-])\s*([\d.]+)px", s))


def measure(c, pw, ph):
    """Computes c.w, c.h (parent size given); lays children out recursively."""
    sz = c.d.get("size", ["default", "default"] if c.type == "label" else ["100%", "100%"])
    w, h = (length(s, p) if s != "fill" else None for s, p in zip(sz, (pw, ph)))
    if c.type == "label":
        c.scale = c.d.get("font_scale_factor", 1.0) * {"large": 1.5 if c.d.get("font_type") != "MinecraftTen" else 1.35}.get(c.d.get("font_size"), 1)
        c.ten = c.d.get("font_type") == "MinecraftTen"
        col = c.d.get("color", [1, 1, 1]); col = tuple(round(v * 255) for v in col) if isinstance(col, list) else (255, 255, 255)
        c.lines, lw = wrap(runs(str(c.text or ""), col), w, c.scale, c.ten)
        c.w = w if w is not None else lw
        c.lw, c.h = lw, h if h is not None else len(c.lines) * 10 * c.scale
        return
    if sz[0] == "fill": w = getattr(c, "fill_w", pw)
    if sz[1] == "fill": h = getattr(c, "fill_h", ph)
    kids = [k for k in c.kids if k.visible]
    c.kids = kids
    if c.type in ("stack_panel",):
        hor = c.d.get("orientation", "vertical") == "horizontal"
        ax = 0 if hor else 1
        fixed, fills = 0, []
        for k in kids:
            ks = k.d.get("size", ["100%", "100%"])
            if ks[ax] == "fill": fills.append(k); continue
            measure(k, w or 0, h or 0); fixed += k.w if hor else k.h
        total = w if hor else h
        for k in fills:
            f = max(0, ((total or 0) - fixed) / len(fills))
            if hor: k.fill_w = f
            else: k.fill_h = f
            measure(k, w or 0, h or 0)
            fixed += f
        if total is not None and fixed > total + .6: warn(f"stack '{c.name}' overflows by {fixed - total:.1f}px ({fixed:.0f} > {total:.0f})")
        if hor and w is None: w = fixed
        if not hor and h is None: h = fixed + extra(sz[1])
        if hor and h is None: h = max([k.h for k in kids] or [0])
    else:
        for k in kids: measure(k, w or 0, h or 0)
        if h is None: h = max([k.h for k in kids] or [0]) + extra(sz[1])
        if w is None: w = max([k.w for k in kids] or [0]) + extra(sz[0])
    c.w, c.h = w, h


AX = {"left": 0, "right": 1, "middle": .5, "center": .5, "top": 0, "bottom": 1}


def anchors(a):
    if a in (None, "center"): return .5, .5
    p = a.split("_")
    if p[0] in ("top", "bottom"): return AX[p[1]], AX[p[0]]
    return AX[p[0]], .5


def place(c, x, y, layer, clip, out):
    c.x, c.y = x, y
    layer += c.d.get("layer", 0)
    out.append((layer, len(out), c, clip))
    if c.type == "scroll":
        clip2 = (x, y, x + c.w, y + c.h)
        k = c.kids[0]
        inner = length(c.d["$scrolling_pane_size"][0], c.w)
        measure(k, inner, c.h)
        c.over = k.h - c.h
        place(k, x, y, layer + 1, clip2, out)
        return
    pos = 0
    hor = c.d.get("orientation", "vertical") == "horizontal"
    for k in c.kids:
        ox, oy = (length(o, p) if not isinstance(o, (int, float)) else o for o, p in zip(k.d.get("offset", [0, 0]), (c.w, c.h)))
        if c.type == "stack_panel":
            kx, ky = (x + pos, y + (c.h - k.h) / 2) if hor else (x + (c.w - k.w) / 2, y + pos)
            pos += k.w if hor else k.h
        else:
            ax, ay = anchors(k.d.get("anchor_from")); kx, ky = x + (c.w - k.w) * ax, y + (c.h - k.h) * ay
        place(k, kx + ox, ky + oy, layer, clip, out)


_tex = {}


def texture(path):
    if path not in _tex:
        im = None
        for root in (RP, A.samples):
            for ext in (".png", ".tga"):
                p = f"{root}/{path}{ext}"
                if root and im is None and os.path.exists(p): im = Image.open(p).convert("RGBA")
        meta = f"{RP}/{path}.json"
        _tex[path] = (im, json.load(open(meta)) if os.path.exists(meta) else None)
        if im is None: warn(f"missing texture {path}")
    return _tex[path]


def nine(im, meta, w, h):
    if not meta: return im.resize((w, h), Image.NEAREST)
    bw, bh = meta["base_size"]; s = meta["nineslice_size"]; kx, ky = im.width / bw, im.height / bh
    e = s
    dst = Image.new("RGBA", (w, h))
    xs, ys = [0, s * kx, im.width - s * kx, im.width], [0, s * ky, im.height - s * ky, im.height]
    ez = e * Z
    if 2 * ez > w or 2 * ez > h: warn(f"nine-slice larger than box {w // Z}x{h // Z} (slice {s})")
    dx, dy = [0, ez, w - ez, w], [0, ez, h - ez, h]
    for i in range(3):
        for j in range(3):
            a, b = round(dx[i + 1] - dx[i]), round(dy[j + 1] - dy[j])
            if a > 0 and b > 0: dst.paste(im.crop([round(v) for v in (xs[i], ys[j], xs[i + 1], ys[j + 1])]).resize((a, b), Image.NEAREST), (round(dx[i]), round(dy[j])))
    return dst


def draw(items, canvas):
    boxes = []
    for layer, _, c, clip in sorted(items, key=lambda t: (t[0], t[1])):
        x, y, w, h = (round(v * Z) for v in (c.x, c.y, c.w, c.h))
        tmp = None
        if c.type == "image" and c.tex and w > 0 and h > 0:
            im, meta = texture(c.tex)
            if im is None: continue
            tmp = Image.new("RGBA", canvas.size); tmp.paste(nine(im, meta, w, h), (x, y))
        elif c.type == "custom":
            tmp = Image.new("RGBA", canvas.size); d = ImageDraw.Draw(tmp); cx = x + w // 2
            u = h / 32
            for a, b, e, f, col in ((-4, 0, 4, 8, (196, 150, 120)), (-4, 8, 4, 20, (30, 34, 48)), (-8, 8, -4, 20, (22, 26, 38)), (4, 8, 8, 20, (22, 26, 38)), (-4, 20, 0, 32, (16, 18, 28)), (0, 20, 4, 32, (18, 21, 32)), (-4, 0, 4, 3, (14, 14, 20))):
                d.rectangle([cx + a * u, y + b * u, cx + e * u, y + f * u], fill=col + (255,))
        elif c.type == "label" and any(c.lines):
            tmp = Image.new("RGBA", canvas.size); d = ImageDraw.Draw(tmp); s = c.scale
            al = c.d.get("text_alignment", "left")
            for n, line in enumerate(c.lines):
                lw = sum(adv(r[0], c.ten, r[2]) * s for r in line)
                px = c.x + ((c.w - lw) / 2 if al == "center" else 0); py = c.y + n * 10 * s
                if clip is None: boxes.append((px, py, lw, c))
                for ch, col, bold in line:
                    f = font(round((10.6 if c.ten else 8) * s * Z)); q = (round(px * Z), round((py + (-.6 if c.ten else .5) * s) * Z)); o = max(1, round(s * Z))
                    d.text((q[0] + o, q[1] + o), ch, font=f, fill=tuple(v // 4 for v in col) + (255,)); d.text(q, ch, font=f, fill=col + (255,))
                    if bold or c.ten: d.text((q[0] + max(1, o // 2), q[1]), ch, font=f, fill=col + (255,))
                    px += adv(ch, c.ten, bold) * s
        if tmp is None: continue
        if clip:
            m = Image.new("L", canvas.size, 0); ImageDraw.Draw(m).rectangle([v * Z for v in clip], fill=255)
            tmp.putalpha(Image.composite(tmp.getchannel("A"), Image.new("L", canvas.size, 0), m))
        canvas.alpha_composite(tmp)


def check_text(c, box):
    """Unclipped labels must stay inside the nearest panel with a visible frame."""
    if c.type == "label" and any(c.lines):
        al = c.d.get("text_alignment")
        x0 = c.x + ((c.w - c.lw) / 2 if al == "center" else 0)
        b = box
        over = max(b[0] - x0, x0 + c.lw - b[2], b[1] - c.y - 1, c.y + c.h - b[3] - 1)
        if over > .6: warn(f"text leaves its box by {over:.1f}px: {str(c.text)[:60]!r}")
    if c.type == "scroll":
        if c.over > .6: notes.append(f"{SHOT}: scrolls by {c.over:.0f}px")
        return
    b = (c.x, c.y, c.x + c.w, c.y + c.h) if c.type != "label" and c.name != "h" else box
    for k in c.kids: check_text(k, b)


notes = []


def backdrop(w, h):
    im = Image.new("RGBA", (w * Z, h * Z)); d = ImageDraw.Draw(im)
    for y in range(h * Z):
        t = y / (h * Z); d.line([(0, y), (w * Z, y)], fill=(round(120 - 40 * t), round(160 - 60 * t), round(200 - 130 * t), 255) if t < .55 else (74, 104, 58, 255))
    im.alpha_composite(Image.new("RGBA", im.size, (0, 0, 0, 90)))
    return im


def flat(b):
    if b is None: return ""
    if isinstance(b, str): return b.replace("%%", "%")
    return b.get("text", b.get("translate", "")) + "".join(flat(x) for x in b.get("rawtext", []))


def show(root, G, size, name):
    c = build(*root, G)
    c.d = {**c.d}
    measure(c, *size)
    items = []
    ax, ay = anchors(None); off = [length(o, p) for o, p in zip(c.d.get("offset", [0, 0]), size)]
    place(c, (size[0] - c.w) * ax + off[0], (size[1] - c.h) * ay + off[1], 0, None, items)
    check_text(c, (0, 0, *size))
    im = backdrop(*size); draw(items, im)
    im.convert("RGB").save(f"{A.out}/{name}.png")


data = json.load(open(A.forms)); os.makedirs(A.out, exist_ok=True)
for f in data["forms"]:
    SHOT = f["name"]
    if SHOT.startswith("classic") or (A.names and SHOT not in A.names): continue
    if not re.match(r"sl[pqm]?:", f["title"]): warn(f"unskinned form {f['title']!r}"); continue
    G = {"buttons": [{"text": flat(b["text"]), "icon": b.get("icon")} for b in f.get("buttons", [])], "items": f.get("items", []),
         "global": {"#title_text": f["title"], "#form_text": flat(f.get("body")), "#submit_text": f.get("submit", "")}}
    show(("root@server_form." + ("long_form" if f["type"] == "action" else "custom_form"), {"controls": [c for c in UI["server_form.long_form" if f["type"] == "action" else "server_form.custom_form"][0]["controls"] if "vanilla" not in c]}), G, (400, 214), SHOT)
SHOT = "hud"
if not A.names or "hud" in A.names:
    for i, (n, t) in enumerate(data["bars"] + [["x", "§e+128 XP"], ["x", "§d3 shadows answered your call"]]):
        SHOT = f"hud_{i}"; 
        UI["hud.hud_actionbar_text"][0]["$atext"] = t
        G = {"buttons": [], "items": [], "global": {}}
        def patch(o):
            if isinstance(o, dict): return {k: patch(v) for k, v in o.items()}
            if isinstance(o, list): return [patch(v) for v in o]
            return t if o == "$actionbar_text" else o
        show(("a@", patch(UI["hud.hud_actionbar_text"][0])), G, (427, 240), SHOT)
    for i, (t, s) in enumerate(data["titles"]):
        SHOT = f"title_{i}"
        show(("a@hud.hud_title_text", {"controls": [UI["hud.hud_title_text"][0]["controls"][1]]}), {"buttons": [], "items": [], "global": {"#hud_title_text_string": t, "#hud_subtitle_text_string": s}}, (427, 240), SHOT)
for w in sorted(warnings): print("WARN", w)
for n in sorted(notes): print("note", n)
