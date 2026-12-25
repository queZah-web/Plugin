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
