#!/usr/bin/env python3
"""Draws every System UI texture (textures/sl/ui). Art is S times larger than its logical size;
the .json next to each nine-slice texture gives the logical size (base_size)."""
import json, math, os, shutil, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "SoloLeveling_RP", "textures", "sl", "ui")
S = 4          # texture pixels per UI pixel
SS = 4         # supersampling for icons

ICE, CYAN, BLUE, DEEP = (214, 243, 255), (92, 205, 255), (38, 128, 226), (18, 62, 122)
NAVY = (6, 16, 34)


def out(name):
    p = os.path.join(ROOT, name)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p


def save(im, name, slice_=None, base=None):
    im.save(out(name + ".png"), optimize=True)
    if slice_ is not None:
        json.dump({"nineslice_size": slice_, "base_size": list(base)}, open(out(name + ".json"), "w"))


def vgrad(w, h, top, bot):
    g = Image.new("RGBA", (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        g.putpixel((0, y), tuple(round(a + (b - a) * t) for a, b in zip(top, bot)))
    return g.resize((w, h))


def cut_poly(x0, y0, x1, y1, c):
    """Rectangle with chamfered top-left and bottom-right corners."""
    return [(x0 + c, y0), (x1, y0), (x1, y1 - c), (x1 - c, y1), (x0, y1), (x0, y0 + c)]


def box(w, h, top, bot, border, cut=0, inset=0, glow=None, glow_r=0, bw=1, corner=None, corner_len=0, inner=None):
    """Glass box, sizes in UI pixels."""
    W, H = w * S, h * S
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    i = inset * S
    poly = cut_poly(i, i, W - 1 - i, H - 1 - i, cut * S)
    if glow:
        m = Image.new("L", (W, H), 0)
        ImageDraw.Draw(m).polygon(poly, fill=255)
        m = m.filter(ImageFilter.GaussianBlur(glow_r * S / 2))
        im.paste(Image.new("RGBA", (W, H), glow[:3] + (255,)), (0, 0), m.point(lambda v: v * glow[3] // 255))
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(poly, fill=255)
    im.paste(vgrad(W, H, top, bot), (0, 0), m)
    d = ImageDraw.Draw(im)
    if inner:  # second, dimmer line inside the border
        k = i + 3 * S
        d.line(cut_poly(k, k, W - 1 - k, H - 1 - k, max(0, cut - 1) * S) + [(k + max(0, cut - 1) * S, k)], fill=inner, width=max(1, S // 3))
    d.line(poly + [poly[0]], fill=border, width=bw)
    for t in range(1, bw):
        p = cut_poly(i + t, i + t, W - 1 - i - t, H - 1 - i - t, cut * S)
        d.line(p + [p[0]], fill=border)
    if corner:  # bright brackets in the two square corners
        L, T = corner_len * S, max(2, S // 2 + 1)
        x1, y1 = W - 1 - i, H - 1 - i
        d.rectangle([x1 - L, i, x1, i + T - 1], fill=corner); d.rectangle([x1 - T + 1, i, x1, i + L], fill=corner)
        d.rectangle([i, y1 - T + 1, i + L, y1], fill=corner); d.rectangle([i, y1 - L, i + T - 1, y1], fill=corner)
        if cut:
            c = cut * S
            d.line([(i, i + c), (i + c, i)], fill=corner, width=T)
            d.line([(x1 - c, y1), (x1, y1 - c)], fill=corner, width=T)
    return im


def button(name, top, bot, border, corner, glow=None):
    save(box(24, 16, top, bot, border, cut=3, bw=2, corner=corner, corner_len=3, glow=glow, glow_r=1), name, 5, (24, 16))


def frames():
    save(box(56, 56, (10, 27, 56, 244), (4, 10, 24, 250), CYAN + (255,), cut=6, inset=3, bw=3, glow=(40, 150, 255, 200), glow_r=3,
             corner=ICE + (255,), corner_len=9, inner=(60, 140, 210, 110)), "window", 18, (56, 56))
    save(box(24, 24, (14, 40, 78, 120), (6, 18, 40, 150), (44, 112, 176, 235), cut=3, bw=2, corner=(120, 214, 255, 255), corner_len=3), "panel", 6, (24, 24))
    # Title plate: double-lined box with a soft halo.
    save(box(40, 20, (22, 74, 136, 225), (8, 30, 66, 235), CYAN + (255,), cut=4, inset=1, bw=3, glow=(60, 170, 255, 170), glow_r=2,
             corner=ICE + (255,), corner_len=5, inner=(120, 210, 255, 90)), "plate", 9, (40, 20))
    button("btn", (26, 70, 120, 200), (12, 36, 70, 215), (56, 132, 200, 255), (120, 206, 250, 255))
    button("btn_hover", (48, 122, 190, 225), (24, 72, 128, 230), (130, 222, 255, 255), (235, 250, 255, 255))
    button("btn_pressed", (96, 184, 240, 235), (46, 122, 190, 240), (225, 247, 255, 255), (255, 255, 255, 255))
    button("primary", (32, 122, 214, 240), (14, 62, 138, 245), (120, 220, 255, 255), (235, 250, 255, 255))
    button("primary_hover", (70, 170, 250, 245), (30, 104, 200, 250), (215, 245, 255, 255), (255, 255, 255, 255))
    button("danger", (110, 24, 40, 220), (56, 10, 24, 230), (206, 62, 82, 255), (255, 140, 150, 255))
    button("danger_hover", (172, 40, 60, 235), (98, 18, 36, 240), (255, 130, 142, 255), (255, 225, 228, 255))
    button("gold", (116, 82, 22, 220), (60, 40, 8, 230), (222, 170, 62, 255), (255, 226, 150, 255))
    button("gold_hover", (172, 126, 40, 235), (104, 72, 18, 240), (255, 218, 120, 255), (255, 246, 215, 255))
    button("tab", (16, 44, 80, 170), (8, 22, 46, 190), (38, 92, 146, 255), (62, 128, 186, 255))
    button("tab_hover", (34, 92, 150, 205), (16, 48, 92, 215), (108, 200, 250, 255), (190, 236, 255, 255))
    t = box(24, 16, (46, 150, 236, 235), (16, 70, 150, 245), (170, 234, 255, 255), cut=3, bw=2, corner=(255, 255, 255, 255), corner_len=3)
    ImageDraw.Draw(t).rectangle([5 * S, 14 * S + 2, 19 * S, 15 * S], fill=(235, 250, 255, 255))
    save(t, "tab_active", 5, (24, 16))

    def slot(name, top, bot, border, corner, fill_glow=None):
        im = box(18, 18, top, bot, border, bw=2, corner=corner, corner_len=2)
        save(im, name, 4, (18, 18))
    slot("slot", (9, 24, 48, 215), (12, 32, 62, 215), (36, 88, 138, 255), (64, 134, 190, 255))
    slot("slot_hover", (30, 84, 140, 215), (22, 62, 112, 215), (136, 220, 255, 255), (235, 250, 255, 255))
    slot("slot_sel", (60, 170, 255, 60), (60, 170, 255, 110), (150, 230, 255, 255), (255, 255, 255, 255))
    save(box(24, 24, (18, 52, 96, 205), (6, 16, 36, 225), (44, 112, 176, 255), cut=3, bw=2, corner=(110, 200, 245, 255), corner_len=3), "card", 6, (24, 24))
    save(box(24, 24, (44, 116, 184, 220), (14, 46, 90, 230), (150, 230, 255, 255), cut=3, bw=2, corner=(255, 255, 255, 255), corner_len=4), "card_hover", 6, (24, 24))
    save(box(24, 24, (70, 180, 255, 70), (50, 140, 240, 100), (170, 238, 255, 255), cut=3, bw=3, corner=(255, 255, 255, 255), corner_len=5), "card_sel", 6, (24, 24))
    save(box(24, 24, (10, 30, 60, 225), (4, 12, 28, 235), (70, 170, 235, 255), cut=4, inset=1, bw=2, corner=ICE + (255,), corner_len=3,
             glow=(40, 140, 255, 150), glow_r=2), "hud_plate", 8, (24, 24))
    # Modal form widgets.
    save(box(24, 24, (10, 28, 58, 252), (6, 18, 40, 252), CYAN + (255,), cut=0, bw=2), "list_bg", 4, (24, 24))
    save(box(10, 16, (210, 242, 255, 255), (92, 190, 250, 255), (235, 250, 255, 255), cut=2, bw=2), "knob", 4, (10, 16))
    save(box(10, 16, (255, 255, 255, 255), (150, 220, 255, 255), (255, 255, 255, 255), cut=2, bw=2), "knob_hover", 4, (10, 16))
    save(box(8, 8, (6, 16, 34, 255), (12, 34, 66, 255), (44, 112, 176, 255), bw=2), "track", 2, (8, 8))
    save(box(8, 8, (110, 210, 255, 255), (28, 112, 226, 255), (150, 228, 255, 255), bw=2), "track_fill", 2, (8, 8))
    for name, on, hov in (("toggle_on", 1, 0), ("toggle_off", 0, 0), ("toggle_on_hover", 1, 1), ("toggle_off_hover", 0, 1)):
        edge = (255, 255, 255, 255) if hov else (130, 222, 255, 255) if on else (70, 104, 140, 255)
        t = box(30, 16, (40, 146, 236, 245) if on else (12, 26, 46, 235), (16, 76, 168, 250) if on else (8, 18, 34, 240), edge, cut=3, bw=2)
        k = box(11, 10, (255, 255, 255, 255), (170, 226, 255, 255), (255, 255, 255, 255), cut=2) if on else box(11, 10, (120, 146, 172, 255), (74, 96, 122, 255), (150, 176, 200, 255), cut=2)
        t.alpha_composite(k, ((16 if on else 3) * S, 3 * S))
        save(t, name)
    # HUD level diamond.
    lv = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    dia = lambda r: [(64, 64 - r), (64 + r, 64), (64, 64 + r), (64 - r, 64)]
    m = Image.new("L", lv.size, 0)
    ImageDraw.Draw(m).polygon(dia(54), fill=255)
    lv.paste(Image.new("RGBA", lv.size, (50, 160, 255, 255)), (0, 0), m.filter(ImageFilter.GaussianBlur(6)).point(lambda v: v * 200 // 255))
    d = ImageDraw.Draw(lv)
    for r, c in ((56, CYAN), (51, (8, 22, 48)), (46, (44, 112, 176)), (44, (8, 24, 54))):
        d.polygon(dia(r), fill=c + (255,))
    save(lv, "level")
    # Lines that fade out to the sides.
    for name, fade in (("line", 1), ("line_mid", 2)):
        W = 128
        im = Image.new("RGBA", (W, S))
        for x in range(W):
            a = 1 - x / W if fade == 1 else 1 - abs(x - W / 2) / (W / 2)
            for y in range(S):
                im.putpixel((x, y), (112, 212, 255, round(235 * a)))
        save(im, name)
    Image.new("RGBA", (4, 4), (0, 0, 0, 0)).save(out("blank.png"))


BARS = {
    "hp": ((255, 116, 122), (206, 26, 52)), "mp": ((110, 200, 255), (24, 92, 224)), "xp": ((255, 236, 140), (232, 162, 24)),
    "fatigue": ((255, 186, 110), (222, 100, 24)), "stamina": ((140, 255, 214), (18, 170, 132)),
}


def bars():
    """0..20 fill steps. Logical 102x6 with a 1px frame, so the frame never stretches."""
    d_ = out("bars")
    shutil.rmtree(d_, ignore_errors=True)
    K = 2
    for kind, (hi, lo) in BARS.items():
        for n in range(21):
            W, H = 102 * K, 6 * K
            im = Image.new("RGBA", (W, H), (4, 11, 24, 235))
            d = ImageDraw.Draw(im)
            fill = n * 5 * K
            if n:
                im.paste(vgrad(fill, H - 2 * K, hi + (255,), lo + (255,)), (K, K))
                d.line([(K, K), (K + fill - 1, K)], fill=tuple(min(255, c + 60) for c in hi) + (255,))
                if n < 20:
                    d.rectangle([K + fill - 2, K, K + fill - 1, H - K - 1], fill=(255, 255, 255, 255))
            for t in range(1, 10):  # segment marks
                x = K + t * 10 * K
                d.line([(x, K), (x, H - K - 1)], fill=(4, 11, 24, 150))
            d.rectangle([0, 0, W - 1, H - 1], outline=(58, 126, 184, 255), width=1)
            save(im, f"bars/{kind}_{n}", 1, (102, 6))
    # HUD copies: names are fixed-width codes the HUD cuts out of the action bar text.
    shutil.rmtree(out("hud"), ignore_errors=True)
    os.makedirs(out("hud"))
    for code, kind in (("h", "hp"), ("m", "mp"), ("x", "xp"), ("f", "fatigue")):
        for n in range(21):
            for ext in (".png", ".json"):
                shutil.copy(out(f"bars/{kind}_{n}{ext}"), out(f"hud/{code}{n:02d}{ext}"))


# ------------------------------------------------------------------ icons
N = 16 * S * SS


def glyph(draw_fn, name, color=(150, 226, 255), color2=(48, 146, 236), size=16):
    """draw_fn draws a white mask in 16x16 units; it gets a gradient and an outline."""
    m = Image.new("L", (N, N), 0)
    draw_fn(Pen(m))
    m = m.resize((16 * S, 16 * S), Image.LANCZOS)
    im = Image.new("RGBA", m.size, (0, 0, 0, 0))
    edge = m.filter(ImageFilter.MaxFilter(5))
    im.paste(Image.new("RGBA", m.size, (3, 12, 28, 255)), (0, 0), edge.point(lambda v: v * 210 // 255))
    im.paste(vgrad(*m.size, color + (255,), color2 + (255,)), (0, 0), m)
    save(im, name)


class Pen:
    def __init__(self, m):
        self.d, self.k = ImageDraw.Draw(m), N / 16

    def p(self, pts, fill=255):
        self.d.polygon([(x * self.k, y * self.k) for x, y in pts], fill=fill)

    def l(self, pts, w=1.6, fill=255):
        q = [(x * self.k, y * self.k) for x, y in pts]
        self.d.line(q, fill=fill, width=round(w * self.k), joint="curve")
        r = w * self.k / 2
        for x, y in (q[0], q[-1]):
            self.d.ellipse([x - r, y - r, x + r, y + r], fill=fill)

    def o(self, x, y, r, fill=255, ry=None):
        ry = ry or r
        self.d.ellipse([(x - r) * self.k, (y - ry) * self.k, (x + r) * self.k, (y + ry) * self.k], fill=fill)

    def r(self, x0, y0, x1, y1, fill=255):
        self.d.rectangle([x0 * self.k, y0 * self.k, x1 * self.k, y1 * self.k], fill=fill)


def icons():
    def sword(p):
        p.p([(13.8, 1.6), (13.8, 4.6), (6.8, 11.2), (4.8, 9.2), (11, 1.6)]); p.l([(3, 7.8), (8.2, 13)], 1.7); p.l([(5, 11), (2.4, 13.6)], 2)

    def boot(p):
        p.p([(4, 2), (9, 2), (9, 8), (14, 10.4), (14, 13), (4, 13)]); p.l([(1, 4.5), (3, 4.5)], 1); p.l([(.8, 7.5), (3, 7.5)], 1); p.l([(1, 10.5), (3, 10.5)], 1)

    def shield(p):
        p.p([(8, 1.4), (14, 3.4), (13.4, 9), (8, 14.8), (2.6, 9), (2, 3.4)]); p.p([(8, 3.6), (11.8, 4.9), (11.4, 8.4), (8, 12)], 0)

    def orb(p):
        p.p([(8, 1), (10, 6), (15, 8), (10, 10), (8, 15), (6, 10), (1, 8), (6, 6)]); p.o(13, 3, 1.1); p.o(3, 13, 1.1)

    def eye(p):
        p.p([(1, 8), (4.6, 4.4), (8, 3.4), (11.4, 4.4), (15, 8), (11.4, 11.6), (8, 12.6), (4.6, 11.6)]); p.o(8, 8, 3, 0); p.o(8, 8, 1.6)

    def gate(p):
        p.o(8, 8, 7); p.o(8, 8, 5.2, 0)
        for a in range(4):
            t = a * math.pi / 2
            p.l([(8 + 4.6 * math.cos(t + i * .32) * (1 - i / 6), 8 + 4.6 * math.sin(t + i * .32) * (1 - i / 6)) for i in range(6)], 1.3)

    def crown(p):
        p.p([(1.6, 4), (5, 7.4), (8, 2), (11, 7.4), (14.4, 4), (13, 11), (3, 11)]); p.r(3, 12.2, 13, 14)

    def star(p):
        p.p([(8 + (7 if i % 2 == 0 else 3) * math.sin(i * math.pi / 5), 8.4 - (7 if i % 2 == 0 else 3) * math.cos(i * math.pi / 5)) for i in range(10)])

    def person(p, x, y, k=1.0):
        p.o(x, y, 2.5 * k); p.p([(x - 4.2 * k, y + 8.4 * k), (x - 3.4 * k, y + 4.4 * k), (x - 1.4 * k, y + 3.2 * k), (x + 1.4 * k, y + 3.2 * k), (x + 3.4 * k, y + 4.4 * k), (x + 4.2 * k, y + 8.4 * k)])

    def party(p):
        person(p, 4.2, 5.2, .82); person(p, 11.8, 5.2, .82)
        p.o(8, 6, 3.4, 0); p.p([(2.6, 16), (3.6, 9.4), (12.4, 9.4), (13.4, 16)], 0); person(p, 8, 5.8, .95)

    def flag(p):
        p.r(2.4, 1.4, 4, 14.8); p.p([(5, 2), (14.4, 2), (11.6, 5.4), (14.4, 9), (5, 9)])

    def card(p):
        p.r(1, 3, 15, 13); p.r(2.4, 4.4, 13.6, 11.6, 0); p.o(5.4, 7, 1.5); p.r(3.4, 9.2, 7.4, 10.6); p.r(9, 6, 12.6, 7.2); p.r(9, 8.6, 12.6, 9.8)

    def gear(p):
        for a in range(8):
            t = a * math.pi / 4
            p.l([(8, 8), (8 + 6 * math.cos(t), 8 + 6 * math.sin(t))], 2.6)
        p.o(8, 8, 5); p.o(8, 8, 2.2, 0)

    def back(p):
        p.l([(9.4, 3.4), (4.6, 8), (9.4, 12.6)], 2.1); p.l([(5, 8), (13, 8)], 2.1)

    def arrow(p):
        p.l([(5.8, 3.4), (10.6, 8), (5.8, 12.6)], 2.1)

    def drop(p):
        p.l([(3.4, 5.6), (8, 10.4), (12.6, 5.6)], 2.2)

    def gift(p):
        p.r(1.6, 5, 14.4, 7.8); p.r(2.6, 8.8, 7.2, 14.4); p.r(8.8, 8.8, 13.4, 14.4); p.l([(8, 4.4), (4.6, 1.8), (4, 4)], 1.3); p.l([(8, 4.4), (11.4, 1.8), (12, 4)], 1.3)

    def alert(p):
        p.p([(8, .8), (15.2, 8), (8, 15.2), (.8, 8)]); p.p([(8, 3), (13, 8), (8, 13), (3, 8)], 0); p.r(7.2, 4.8, 8.8, 8.8); p.r(7.2, 9.8, 8.8, 11.3)

    def door(p):
        p.r(2, 1.6, 9, 14.4); p.r(3.5, 3.1, 7.5, 12.9, 0); p.l([(7, 8), (13.6, 8)], 1.7); p.l([(11, 5.2), (13.8, 8), (11, 10.8)], 1.7)

    def plus(p):
        p.r(6.4, 2, 9.6, 14); p.r(2, 6.4, 14, 9.6)

    def minus(p):
        p.r(2, 6.4, 14, 9.6)

    def cross(p):
        p.l([(3.6, 3.6), (12.4, 12.4)], 2.3); p.l([(12.4, 3.6), (3.6, 12.4)], 2.3)

    def frame(p):
        p.r(1.6, 1.6, 14.4, 14.4); p.r(3.2, 3.2, 12.8, 12.8, 0)

    def check(p):
        frame(p); p.r(3.2, 1.6, 14.4, 7, 0); p.r(1.6, 1.6, 9, 3.2); p.l([(4.6, 7.4), (7.6, 10.8), (14, 2.8)], 2.2)

    def coin(p):
        p.o(8, 8, 6.8); p.o(8, 8, 5.2, 0); p.p([(8, 3.8), (11, 8), (8, 12.2), (5, 8)])

    def lock(p):
        p.o(8, 6, 4.2); p.o(8, 6, 2.5, 0); p.r(3, 7, 13, 14.4); p.o(8, 10, 1.3, 0); p.r(7.4, 10, 8.6, 12.6, 0)

    def pen(p):
        p.p([(11, 1.6), (14.4, 5), (6, 13.4), (1.8, 14.2), (2.6, 10)])

    def chart(p):
        p.r(1.8, 9, 5, 14.2); p.r(6.4, 5.4, 9.6, 14.2); p.r(11, 1.8, 14.2, 14.2)

    def monitor(p):
        p.r(1, 2.4, 15, 11.4); p.r(2.4, 3.8, 13.6, 10, 0); p.r(4, 5.4, 9, 6.7); p.r(4, 7.6, 11.6, 8.9); p.r(5, 12.6, 11, 14)

    def question(p):
        p.l([(5, 5.4), (6, 3.2), (8.4, 2.6), (10.8, 3.8), (10.8, 6.2), (8.2, 8.2), (8, 10)], 2); p.o(8, 13.2, 1.3)

    gold, gold2 = (255, 236, 160), (224, 156, 36)
    red, red2 = (255, 156, 160), (214, 40, 62)
    green, green2 = (190, 255, 210), (36, 190, 112)
    grey, grey2 = (116, 140, 164), (66, 86, 108)
    violet, violet2 = (226, 190, 255), (136, 74, 232)
    I = "icons/"
    shutil.rmtree(out("icons"), ignore_errors=True)
    glyph(sword, I + "str", red, red2); glyph(boot, I + "agi", green, green2); glyph(shield, I + "vit", gold, gold2)
    glyph(orb, I + "int"); glyph(eye, I + "per", violet, violet2)
    glyph(gate, I + "gate"); glyph(crown, I + "job", gold, gold2); glyph(star, I + "title", gold, gold2)
    glyph(card, I + "association"); glyph(party, I + "party", green, green2); glyph(flag, I + "guild", gold, gold2)
    glyph(gear, I + "settings"); glyph(back, I + "back"); glyph(arrow, I + "arrow"); glyph(gift, I + "gift", gold, gold2)
    glyph(alert, I + "alert"); glyph(alert, I + "warning", red, red2); glyph(door, I + "exit", red, red2)
    glyph(plus, I + "add", green, green2); glyph(minus, I + "remove", red, red2); glyph(cross, I + "no", red, red2)
    glyph(check, I + "check", green, green2); glyph(frame, I + "uncheck", grey, grey2); glyph(coin, I + "gold", gold, gold2)
    glyph(pen, I + "edit"); glyph(chart, I + "ranking"); glyph(monitor, I + "display"); glyph(sword, I + "fight")
    glyph(plus, "plus", green, green2); glyph(plus, "plus_off", grey, grey2); glyph(lock, "lock", grey, grey2)
    glyph(drop, I + "drop"); glyph(cross, "close", ICE, CYAN); glyph(question, "unknown", violet, violet2)


# Rank letters, drawn as strokes on a 10x12 grid.
LETTERS = {
    "E": [[(8.4, 1), (2, 1), (2, 11), (8.4, 11)], [(2, 6), (7.4, 6)]],
    "D": [[(2, 1), (5.4, 1), (8.6, 3.8), (8.6, 8.2), (5.4, 11), (2, 11), (2, 1)]],
    "C": [[(8.6, 2.6), (6.6, 1), (3.8, 1), (1.8, 3.4), (1.8, 8.6), (3.8, 11), (6.6, 11), (8.6, 9.4)]],
    "B": [[(2, 1), (6.4, 1), (8, 2.6), (8, 4.6), (6.4, 6), (2, 6)], [(6.4, 6), (8.6, 7.6), (8.6, 9.4), (6.6, 11), (2, 11), (2, 1)]],
    "A": [[(1.4, 11), (5, 1), (8.6, 11)], [(2.8, 7.6), (7.2, 7.6)]],
    "S": [[(8.4, 2.6), (6.6, 1), (3.6, 1), (1.8, 2.6), (1.8, 4.4), (3.4, 5.8), (6.8, 6.4), (8.4, 7.8), (8.4, 9.4), (6.6, 11), (3.6, 11), (1.6, 9.4)]],
    "N": [[(2, 11), (2, 1), (8.2, 11), (8.2, 1)]],
}
RANK_COLORS = {"E": (176, 190, 206), "D": (255, 240, 120), "C": (120, 255, 150), "B": (110, 170, 255), "A": (255, 130, 246), "S": (255, 196, 64), "N": (255, 92, 92)}


def ranks():
    W = 24 * S * 2
    for r, col in RANK_COLORS.items():
        im = Image.new("RGBA", (W, W), (0, 0, 0, 0))
        c, R = W / 2, W / 2 - 10
        hexa = lambda q: [(c + q * math.sin(i * math.pi / 3), c - q * math.cos(i * math.pi / 3)) for i in range(6)]
        m = Image.new("L", (W, W), 0)
        ImageDraw.Draw(m).polygon(hexa(R), fill=255)
        im.paste(Image.new("RGBA", (W, W), col + (255,)), (0, 0), m.filter(ImageFilter.GaussianBlur(5)).point(lambda v: v * 170 // 255))
        d = ImageDraw.Draw(im)
        d.polygon(hexa(R), fill=col + (255,)); d.polygon(hexa(R - 5), fill=(6, 16, 34, 255))
        d.polygon(hexa(R - 11), fill=tuple(v // 3 for v in col) + (255,)); d.polygon(hexa(R - 14), fill=(9, 22, 46, 255))
        k = W * .046
        ox, oy = c - 5.1 * k, c - 6 * k
        for grow, colr in ((9, tuple(v // 3 for v in col) + (255,)), (0, tuple(min(255, v + 40) for v in col) + (255,))):
            for st in LETTERS[r]:
                q = [(ox + x * k, oy + y * k) for x, y in st]
                w = round(1.9 * k + grow)
                d.line(q, fill=colr, width=w, joint="curve")
                for x, y in (q[0], q[-1]):
                    d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=colr)
        save(im.resize((W // 2, W // 2), Image.LANCZOS), f"ranks/{r}")


if __name__ == "__main__":
    keep = {}
    for f in os.listdir(ROOT):
        p = os.path.join(ROOT, f)
        shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    frames(); bars(); icons(); ranks()
    print("textures written to", os.path.normpath(ROOT))
