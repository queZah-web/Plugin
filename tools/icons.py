"""16x16 item icons. Shapes are laid down by hand, then lit from the top left and outlined."""
from PIL import Image
from kit import RAMP

ICONS = {}


class Icon:
    def __init__(self):
        self.p = {}

    def px(self, x, y, ramp, v=3):
        if 0 <= x < 16 and 0 <= y < 16:
            self.p[x, y] = (ramp, v)
        return self

    def rows(self, y, spans, ramp, v=3):
        """spans: list of (x0, x1) per row, None to skip"""
        for i, s in enumerate(spans):
            if s:
                for x in range(s[0], s[1] + 1):
                    a = 1 if (x == s[0] or i == 0) else (-1 if x == s[1] or i == len(spans) - 1 else 0)
                    self.px(x, y + i, ramp, v + a)
        return self

    def line(self, x0, y0, x1, y1, ramp, v=3, thick=1):
        n = max(abs(x1 - x0), abs(y1 - y0))
        for i in range(n + 1):
            x, y = round(x0 + (x1 - x0) * i / n), round(y0 + (y1 - y0) * i / n)
            self.px(x, y, ramp, v + (i % 4 == 1) * .6)
            if thick > 1:
                self.px(x + 1, y, ramp, v - 1)
        return self

    def done(self, name):
        im = Image.new("RGBA", (16, 16))
        for (x, y), (r, v) in self.p.items():
            im.putpixel((x, y), RAMP[r][max(0, min(5, round(v)))] + (255,))
        for (x, y), (r, _) in self.p.items():
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                q = (x + dx, y + dy)
                if q not in self.p and 0 <= q[0] < 16 and 0 <= q[1] < 16:
                    c = RAMP[r][0]
                    im.putpixel(q, tuple(int(k * .62) for k in c) + (255,))
        ICONS[name] = im


def I():
    return Icon()


# --- materials
I().rows(8, [(2, 11), (2, 12), (2, 11)], "wood").rows(4, [(4, 13), (4, 14), (4, 13)], "pale").rows(11, [(5, 12), (4, 12)], "bark") \
    .px(14, 5, "rope", 5).px(12, 9, "rope", 4).px(7, 5, "pale", 1).px(6, 9, "wood", 1).done("timber")
I().rows(3, [(7, 10), (6, 12), (4, 13), (3, 13), (2, 12), (2, 11), (3, 10), (4, 8)], "shale").line(6, 5, 10, 8, "shale", 1) \
    .line(7, 4, 10, 5, "shale", 5).rows(11, [(9, 12), (9, 13)], "shale", 2).done("shale")
I().rows(3, [(6, 9), (4, 11), (3, 12), (2, 13), (2, 13), (3, 13), (3, 12), (5, 10)], "shale", 2) \
    .rows(4, [(6, 8), (5, 7)], "bloom", 4).rows(7, [(9, 11), (8, 11), (9, 10)], "bloom", 3).rows(8, [(4, 5), (4, 6)], "bloom", 3) \
    .px(11, 5, "bloom", 4).done("bloom")
I().rows(6, [(5, 13), (4, 13), (3, 12), (2, 12), (2, 11)], "iron", 3).line(5, 6, 12, 6, "iron", 5).line(6, 8, 9, 8, "iron", 1) \
    .px(11, 9, "rust", 3).px(10, 10, "rust", 2).done("bar")
I().rows(2, [(7, 8), (6, 9), (6, 9), (6, 9), (6, 9), (6, 9), (6, 9), (6, 9), (6, 9), (6, 9)], "brine", 3).line(7, 3, 7, 10, "brine", 5) \
    .rows(7, [(11, 12), (10, 12), (10, 12), (10, 12), (10, 12)], "brine", 2).rows(8, [(3, 4), (3, 5), (3, 5), (3, 5)], "brine", 2) \
    .rows(12, [(3, 12), (4, 11)], "pale", 2).done("brine")
I().line(4, 13, 7, 3, "rope", 3).line(6, 13, 8, 2, "rope", 4).line(8, 13, 8, 4, "rope", 2).line(10, 13, 11, 3, "rope", 3) \
    .line(12, 12, 13, 5, "rope", 2).rows(9, [(5, 12), (5, 12)], "bark", 3).done("fibre")
I().rows(3, [(4, 10), (3, 12), (3, 13), (2, 13), (2, 13), (2, 12), (3, 12), (3, 13), (4, 13), (5, 11)], "cloth") \
    .line(5, 5, 11, 6, "cloth", 1).line(4, 9, 10, 9, "cloth", 1).rows(10, [(9, 12), (9, 12)], "tar", 2).px(6, 7, "tar", 2).done("tarcloth")
I().rows(5, [(5, 10), (4, 11), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (5, 10)], "tar", 2).rows(3, [(6, 9), (6, 9)], "iron", 3) \
    .line(5, 7, 5, 9, "tar", 5).rows(8, [(7, 10), (7, 10)], "signal", 3).done("tar")
I().rows(7, [(3, 8), (2, 9), (2, 9), (2, 9), (3, 8)], "brass").rows(3, [(8, 12), (7, 13), (7, 13), (8, 12)], "brass", 4) \
    .rows(9, [(5, 6)], "brass", 0).rows(4, [(10, 10), (10, 10)], "brass", 0).rows(11, [(10, 13), (10, 13)], "brass", 3).done("brass")
# --- salvage
g = I()
for x, y in ((7, 1), (8, 1), (7, 14), (8, 14), (1, 7), (1, 8), (14, 7), (14, 8), (3, 3), (12, 3), (3, 12), (12, 12)):
    g.px(x, y, "iron", 4)
g.rows(2, [(6, 9), (4, 11), (3, 12), (3, 12), (2, 13), (2, 13), (2, 13), (2, 13), (3, 12), (3, 12), (4, 11), (6, 9)], "iron")
for x in range(6, 10):
    for y in range(6, 10):
        g.p.pop((x, y), 0)
g.px(4, 10, "rust", 3).px(5, 11, "rust", 3).px(11, 5, "rust", 4).done("sprocket")
s = I()
for i in range(5):
    s.line(4, 3 + i * 2 + 1, 11, 3 + i * 2 - 1, "steel", 4).px(11, 4 + i * 2, "steel", 1)
s.line(5, 13, 10, 13, "steel", 3).done("spring")
I().line(3, 12, 11, 4, "iron", 4).line(4, 13, 12, 5, "iron", 2).line(4, 12, 12, 4, "iron", 3) \
    .line(10, 2, 13, 5, "rust", 4).line(2, 11, 5, 14, "rust", 3).line(9, 3, 12, 6, "rust", 2).done("pipe")
I().rows(4, [(2, 13)] * 8, "verdi").px(3, 5, "brass", 5).px(12, 5, "brass", 5).px(3, 10, "brass", 4).px(12, 10, "brass", 4) \
    .line(7, 6, 9, 8, "rust", 3).line(8, 6, 10, 8, "rust", 4).px(9, 9, "rust", 2).done("plate")


# --- tools
def haft(i, wrap="rope"):
    return i.line(3, 13, 11, 5, "wood", 3, 2).line(4, 11, 5, 10, wrap, 4, 2)


def hatchet(name, head):
    haft(I()).rows(1, [(8, 10), (7, 12), (6, 12), (6, 11), (7, 10), (8, 9)], head).line(6, 3, 8, 1, head, 5).line(10, 5, 12, 3, "rope", 3).done(name)


def pick(name, head):
    haft(I()).rows(2, [(4, 10), (5, 12), (10, 13), (11, 14), (12, 14), (13, 14), (13, 14), (13, 13)], head) \
        .line(5, 2, 10, 2, head, 5).px(11, 5, "rope", 4).px(10, 5, "rope", 3).done(name)


for t, h in (("shale", "shale"), ("iron", "steel"), ("steel", "verdi")):
    hatchet(t + "_hatchet", h)
    pick(t + "_pick", h)
I().line(1, 14, 11, 4, "pale", 3, 2).line(10, 5, 14, 1, "steel", 5).line(11, 5, 14, 2, "steel", 2).line(9, 3, 8, 5, "steel", 3) \
    .line(7, 6, 9, 5, "rope", 4).px(7, 7, "rope", 3).done("gaff")
I().rows(4, [(4, 10), (3, 11), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (5, 10)], "cloth", 4).rows(6, [(7, 8), (6, 9), (7, 8)], "signal", 3) \
    .line(12, 11, 14, 13, "cloth", 3).done("bandage")
I().rows(2, [(3, 12)] * 12, "verdi", 2).rows(3, [(5, 11)] * 10, "cloth", 4).line(6, 5, 10, 5, "tar", 2).line(6, 7, 9, 7, "tar", 2) \
    .line(6, 9, 10, 9, "tar", 2).line(4, 2, 4, 13, "rope", 3).px(9, 11, "signal", 3).px(10, 11, "signal", 3).done("logbook")


# --- powder, rounds, fittings
I().rows(9, [(6, 9), (4, 11), (3, 12), (2, 13)], "tar", 3).rows(12, [(2, 13)], "tar", 2).px(7, 8, "tar", 4).px(5, 10, "brine", 4) \
    .px(8, 10, "brine", 5).px(10, 11, "brine", 3).px(6, 12, "signal", 4).px(11, 12, "brine", 4).px(4, 12, "signal", 3).done("flash")
I().rows(3, [(3, 12), (3, 12), (3, 12)], "iron", 3).rows(6, [(5, 7), (5, 7), (5, 7)], "steel", 3).rows(6, [(9, 11), (9, 10), (10, 11), (11, 12)], "brass", 3) \
    .line(6, 9, 4, 12, "rust", 3, 2).px(4, 4, "brass", 5).px(11, 4, "brass", 5).done("lockwork")


def rounds(name, tip, case, tall, n):
    i = I()
    for k in range(n):
        x = 2 + k * (12 // n) + (n == 2) * 1
        i.rows(13 - tall, [(x, x + 2)] * 3, tip, 3).rows(16 - tall, [(x, x + 2)] * (tall - 3), case, 3)
    i.done(name)


rounds("rivet", "iron", "brass", 7, 3)
rounds("scrapshot", "rust", "signal", 9, 2)
rounds("long_bolt", "steel", "brass", 11, 3)
I().line(3, 11, 11, 3, "tar", 3, 2).line(4, 12, 12, 4, "tar", 2, 2).line(3, 10, 10, 3, "tar", 4).px(5, 10, "rust").px(8, 7, "rust").px(11, 4, "rust", 4).done("muffler")
I().line(3, 11, 7, 7, "brass", 3, 2).line(4, 12, 8, 8, "brass", 2, 2).line(8, 6, 11, 3, "verdi", 3, 2).line(9, 7, 13, 3, "verdi", 2, 2) \
    .line(7, 7, 9, 9, "brass", 5).px(12, 2, "brine", 5).px(13, 3, "brine", 4).done("spyglass_sight")
I().rows(3, [(6, 9), (4, 11), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (6, 9)], "iron", 2).rows(5, [(6, 9), (5, 10), (5, 10), (6, 9)], "steel", 3) \
    .px(7, 7, "brass", 5).px(8, 7, "brass", 4).rows(11, [(6, 9), (6, 9)], "tar", 3).done("deep_drum")

# --- armour
I().rows(2, [(6, 9), (4, 11), (3, 12), (3, 12), (3, 12), (3, 12), (3, 12), (2, 13), (2, 13)], "signal", 2) \
    .rows(6, [(6, 9), (5, 10), (5, 10), (6, 9)], "tar", 1).line(5, 3, 8, 2, "signal", 4).done("oilskin_hood")
I().rows(3, [(5, 10), (2, 13), (1, 14), (1, 14), (3, 12), (3, 12), (3, 12), (3, 12), (3, 12), (3, 12), (3, 12)], "signal", 2) \
    .line(8, 4, 8, 13, "signal", 0).px(9, 6, "brass", 5).px(9, 9, "brass", 5).px(9, 12, "brass", 5).rows(3, [(6, 9)], "tar", 2).done("oilskin_coat")
I().rows(2, [(4, 11), (4, 11), (4, 11), (3, 12)], "signal", 2).rows(6, [(3, 6)] * 8, "signal", 2).rows(6, [(9, 12)] * 8, "signal", 2) \
    .rows(2, [(4, 11)], "tar", 3).px(7, 2, "brass", 5).done("oilskin_trousers")
I().rows(4, [(3, 6)] * 6 + [(1, 6), (1, 6)], "tar", 3).rows(4, [(9, 12)] * 6 + [(9, 14), (9, 14)], "tar", 3) \
    .rows(4, [(3, 6)], "signal", 3).rows(4, [(9, 12)], "signal", 3).done("oilskin_boots")
I().rows(1, [(6, 9), (4, 11), (3, 12), (2, 13), (2, 13), (2, 13), (2, 13), (2, 13), (3, 12), (4, 11)], "brass", 3) \
    .rows(11, [(2, 13), (1, 14), (2, 13)], "verdi", 3).rows(4, [(6, 9), (5, 10), (5, 10), (6, 9)], "tar", 1).px(6, 5, "brine", 4).px(6, 4, "brine", 5) \
    .line(8, 4, 8, 7, "brass", 1).px(3, 6, "brass", 5).px(12, 6, "brass", 1).px(4, 12, "brass", 5).px(11, 12, "brass", 5).done("diver_helm")
I().rows(2, [(4, 6), (3, 6)], "brass", 3).rows(2, [(9, 11), (9, 12)], "brass", 3) \
    .rows(4, [(1, 14), (1, 14), (2, 13), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (4, 11)], "verdi", 3).rows(6, [(6, 9), (6, 9), (6, 9)], "brass", 3) \
    .px(3, 5, "brass", 5).px(12, 5, "brass", 5).px(5, 11, "rust", 3).px(6, 12, "rust", 2).px(10, 10, "rust", 3).done("diver_plate")
I().rows(2, [(4, 11), (4, 11), (3, 12)], "tar", 3).rows(5, [(3, 6)] * 9, "verdi", 3).rows(5, [(9, 12)] * 9, "verdi", 3) \
    .rows(8, [(3, 6), (3, 6)], "brass", 3).rows(8, [(9, 12), (9, 12)], "brass", 3).px(4, 12, "rust").px(10, 13, "rust").done("diver_greaves")
I().rows(4, [(3, 6)] * 5, "cloth", 2).rows(4, [(9, 12)] * 5, "cloth", 2).rows(9, [(1, 6), (1, 6), (1, 6)], "iron", 2) \
    .rows(9, [(9, 14), (9, 14), (9, 14)], "iron", 2).line(3, 7, 6, 7, "brass", 4).line(9, 7, 12, 7, "brass", 4).done("diver_boots")

haft(I()).rows(1, [(7, 11), (6, 12), (5, 13), (5, 13), (6, 12), (8, 10)], "bark", 3).line(6, 3, 8, 1, "rope", 4).line(10, 6, 13, 3, "rope", 3).done("rigging_mallet")
I().rows(6, [(3, 12)] * 8, "brass", 3).rows(2, [(5, 10), (4, 5), (4, 5), (4, 5)], "iron", 4).rows(3, [(10, 11), (10, 11), (10, 11)], "iron", 2) \
    .rows(8, [(4, 5), (4, 5)], "signal", 3).rows(8, [(7, 8), (7, 8)], "brine", 4).rows(8, [(10, 11), (10, 11)], "verdi", 3).rows(11, [(6, 9)], "tar", 2).done("signal_lock")
I().rows(1, [(4, 11)] * 14, "wood", 3).line(6, 2, 6, 13, "wood", 1).line(9, 2, 9, 13, "wood", 1).rows(3, [(4, 11)], "iron", 3).rows(11, [(4, 11)], "iron", 3) \
    .px(10, 8, "brass", 5).px(10, 9, "brass", 3).done("timber_door")
I().rows(1, [(4, 11)] * 14, "iron", 3).rows(3, [(6, 9), (6, 9), (6, 9)], "brass", 3).rows(4, [(7, 8)], "tar", 1).rows(9, [(4, 11)], "verdi", 3).rows(12, [(4, 11)], "verdi", 3) \
    .px(5, 2, "rust", 3).px(10, 7, "brass", 5).px(5, 11, "rust", 4).done("bulkhead_door")


I().rows(7, [(4, 11), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (5, 10)], "rust", 2).rows(5, [(5, 10), (5, 10)], "rope", 3).line(8, 4, 10, 1, "rope", 4) \
    .px(11, 1, "signal", 5).px(10, 0, "brass", 5).line(5, 8, 5, 11, "rust", 4).rows(9, [(7, 9), (8, 10)], "tar", 2).done("tar_pot")
I().rows(2, [(6, 9), (4, 11), (3, 12), (2, 13), (2, 13), (2, 13), (2, 13), (2, 13), (2, 13), (3, 12), (4, 11), (6, 9)], "signal", 2) \
    .rows(6, [(6, 9), (6, 9), (6, 9), (6, 9)], "brass", 3).px(3, 3, "tar", 3).px(12, 3, "tar", 2).px(3, 12, "tar", 3).px(12, 12, "tar", 2) \
    .line(4, 5, 6, 3, "signal", 4).px(7, 7, "tar", 1).px(8, 8, "tar", 1).done("limpet")
I().rows(2, [(4, 11), (3, 12)], "iron", 3).rows(4, [(4, 11)] * 8, "tar", 3).rows(12, [(3, 12), (4, 11)], "iron", 3).rows(7, [(4, 11), (4, 11)], "signal", 3) \
    .px(6, 7, "tar", 1).px(7, 8, "tar", 1).px(10, 7, "tar", 1).px(9, 8, "tar", 1).rows(0, [(7, 8), (6, 9)], "brass", 4).done("depth_charge")


I().rows(3, [(6, 9), (4, 11), (3, 12), (3, 12), (3, 12), (3, 12), (4, 11), (6, 9)], "signal", 3).line(6, 7, 9, 7, "signal", 0).line(7, 5, 7, 9, "signal", 0).px(8, 5, "signal", 1).px(8, 9, "signal", 1) \
    .line(5, 11, 4, 14, "verdi", 3, 2).line(9, 11, 10, 14, "verdi", 2, 2).done("harbour_seal")
I().rows(3, [(2, 13)] * 10, "pale", 4).line(2, 6, 5, 8, "verdi", 2).line(5, 8, 8, 6, "verdi", 2).line(8, 6, 13, 9, "verdi", 2).line(4, 11, 9, 10, "bark", 3).px(10, 5, "signal", 3).px(11, 6, "signal", 3).px(11, 4, "signal", 3).px(12, 5, "signal", 3) \
    .line(6, 3, 6, 12, "pale", 2).line(10, 7, 10, 12, "pale", 2).done("chart")
I().rows(5, [(4, 11), (3, 12), (2, 13), (2, 13), (3, 12), (4, 11)], "bloom", 4).px(5, 7, "bloom", 1).px(8, 6, "bloom", 1).px(10, 8, "bloom", 1).px(7, 9, "bloom", 1).rows(11, [(5, 10)], "bloom", 1).done("hardtack")
I().rows(5, [(3, 12), (2, 13), (2, 13), (2, 13), (3, 12)], "rope", 2).line(3, 7, 12, 6, "bark", 2).line(4, 9, 11, 8, "bark", 3).px(5, 5, "brine", 5).px(9, 6, "brine", 5).px(7, 8, "brine", 4).px(11, 7, "brine", 5).rows(10, [(4, 11)], "bark", 1).done("kelp_cake")


I().line(2, 11, 5, 8, "verdi", 3, 2).line(5, 8, 8, 9, "verdi", 3, 2).line(8, 9, 11, 6, "verdi", 4, 2).line(11, 6, 12, 3, "verdi", 4, 2).px(13, 3, "tar", 1).px(12, 2, "verdi", 5).px(3, 12, "rope", 3).px(6, 10, "rope", 4).px(9, 10, "rope", 4).done("mud_eel")


# --- guns: drawn flat as (from, to, bottom, top, ramp, value) along the barrel, then laid on the diagonal
def gun(name, parts):
    im, c = Image.new("RGBA", (32, 32)), .7071
    solid = {}
    for y in range(32):
        for x in range(32):
            dx, dy = x - 15.5, 15.5 - y
            a, b = (dx + dy) * c, (dy - dx) * c
            for a0, a1, b0, b1, ramp, v in reversed(parts):
                if a0 <= a < a1 and b0 <= b < b1:
                    k = (b - b0) / (b1 - b0)
                    v += (1 if k > .7 else -1 if k < .3 else 0) + (-.6 if int(a - a0) % 5 == 4 and ramp in ("wood", "bark") else 0)
                    solid[x, y] = (ramp, v)
                    break
    for (x, y), (r, v) in solid.items():
        im.putpixel((x, y), RAMP[r][max(0, min(5, round(v)))] + (255,))
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            q = (x + dx, y + dy)
            if q not in solid and 0 <= q[0] < 32 and 0 <= q[1] < 32:
                im.putpixel(q, tuple(int(k * .62) for k in RAMP[r][0]) + (255,))
    ICONS[name] = im


gun("rivet_pistol", [(-9, -4, -9, 1, "wood", 2), (-9, 5, 0, 5, "iron", 3), (3, 11, 1, 4, "steel", 3), (9, 11, 0, 5, "brass", 3),
                     (-4, 1, -4, 0, "tar", 3), (-3, 0, -2.5, 0, "tar", 0), (-7, -4, 5, 7, "rust", 3), (-1, 2, 1, 4, "brass", 3)])
gun("deck_sweeper", [(-18, -8, -5, 1, "bark", 3), (-9, -3, -2, 4, "iron", 3), (-3, 17, 1, 4, "steel", 3), (-3, 17, -2, 1, "iron", 3),
                     (0, 8, -4, 0, "wood", 3), (15, 17, -2, 4, "brass", 3), (-7, -4, -5, -2, "tar", 3), (-8, -6, 4, 6, "brass", 3)])
gun("winch_gun", [(-16, -9, 0, 2, "iron", 2), (-16, -14, -5, 2, "iron", 3), (-9, 5, -1, 5, "verdi", 3), (-6, -2, -8, 0, "bark", 3),
                  (1, 5, -10, -1, "iron", 3), (5, 13, 0, 4, "tar", 4), (12, 14, -1, 5, "rust", 3), (-4, 0, 5, 7, "brass", 3), (-8, -5, 1, 4, "signal", 3)])
gun("lineman_rifle", [(-20, -9, -6, 0, "wood", 3), (-10, 4, -2, 1, "wood", 3), (-9, 1, 0, 4, "iron", 3), (1, 20, 1, 3.2, "steel", 3),
                      (-6, -3, 3, 6, "brass", 3), (-6, -2, -5, -2, "tar", 3), (3, 5, -2, 4, "rope", 3), (10, 12, 0, 4, "rope", 3), (18, 20, 3, 5, "signal", 3)])
gun("gale_carbine", [(-18, -9, -4, 2, "tar", 3), (-18, -16, -6, 3, "rust", 3), (-9, 5, -2, 4, "steel", 3), (-7, -3, -9, -1, "bark", 3), (0, 4, -10, -1, "brass", 3),
                     (5, 13, -1, 4, "verdi", 3), (13, 19, 0.5, 3, "iron", 3), (17, 19, 0, 4, "signal", 3), (-6, 3, 4, 6, "tar", 4), (6, 8, 0, 3, "tar", 1), (10, 12, 0, 3, "tar", 1)])
