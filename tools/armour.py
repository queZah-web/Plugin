"""Worn armour: 64x32 sheets in the standard humanoid layout, painted face by face."""
import random
from PIL import Image
from kit import RAMP, paint, render

BOXES = {  # part: (u, v, w, h, d)
    "head": (0, 0, 8, 8, 8), "body": (16, 16, 8, 12, 4), "arm": (40, 16, 4, 12, 4), "leg": (0, 16, 4, 12, 4),
}
SETS = {
    "oilskin": {"cloth": "signal:grime", "trim": "tar:grime", "hard": "signal:grime"},
    "diver": {"cloth": "cloth:grime", "trim": "brass:plate", "hard": "verdi:drip"},
}


def rects(part):
    u, v, w, h, d = BOXES[part]
    return {"up": (u + d, v, w, d), "down": (u + d + w, v, w, d), "east": (u, v + d, d, h), "north": (u + d, v + d, w, h),
            "west": (u + d + w, v + d, d, h), "south": (u + 2 * d + w, v + d, w, h)}


def fill(im, part, mat, rnd, rows=None, skip=()):
    """rows = (first, last) of the side faces to cover, counted from the top"""
    for face, (x, y, w, h) in rects(part).items():
        if face in skip:
            continue
        tile = paint(w, h, mat, face, rnd)
        if rows and face not in ("up", "down"):
            tile = tile.crop((0, rows[0], w, rows[1]))
            y += rows[0]
        im.paste(tile, (x, y))


def dots(im, spots, ramp, v=5):
    for x, y in spots:
        im.putpixel((x, y), RAMP[ramp][v] + (255,))


def sheets(kind):
    s, rnd = SETS[kind], random.Random(kind)
    one, two = Image.new("RGBA", (64, 32)), Image.new("RGBA", (64, 32))
    fill(one, "head", "brass:grime" if kind == "diver" else s["cloth"], rnd)
    if kind == "diver":
        for y in range(10, 15):  # round port with two bars
            for x in range(9, 15):
                if (x, y) in ((9, 10), (14, 10), (9, 14), (14, 14)):
                    continue
                rim = x in (9, 14) or y in (10, 14)
                one.putpixel((x, y), RAMP["brass"][5 if rim and y < 13 else 1] + (255,) if rim or x == 12 else RAMP["tar"][1] + (255,))
        dots(one, [(10, 11)], "brine")
        for cx in (3, 19):
            for x in range(cx - 1, cx + 3):
                for y in range(10, 14):
                    one.putpixel((x, y), RAMP["tar" if x in (cx, cx + 1) and y in (11, 12) else "brass"][4 if y == 10 else 2] + (255,))
        for x in range(0, 32):
            one.putpixel((x, 15), RAMP["verdi"][2 + (x % 4 == 1) * 3] + (255,))
    else:
        for y in range(10, 16):
            for x in range(9, 15):
                one.putpixel((x, y), (0, 0, 0, 0) if 10 <= y else RAMP["tar"][1] + (255,))
        for x in range(9, 15):
            one.putpixel((x, 10), RAMP["signal"][1] + (255,))
    fill(one, "body", s["hard"], rnd)
    fill(one, "arm", s["cloth"], rnd, (0, 10))
    fill(one, "arm", s["hard"], rnd, (0, 4))
    if kind == "diver":
        dots(one, [(21, 21), (26, 21), (21, 25), (26, 25), (33, 21), (38, 21)], "brass")
        one.paste(paint(4, 4, "brass:plate", "north", rnd), (22, 22))
        one.paste(paint(6, 7, "tar:grime", "south", rnd), (33, 22))
    else:
        for y in range(20, 32):
            one.putpixel((24, y), RAMP["signal"][0] + (255,))
        dots(one, [(25, 22), (25, 25), (25, 28)], "brass")
        for x in range(16, 40):
            one.putpixel((x, 20), RAMP["tar"][3] + (255,))
    fill(one, "leg", "iron:grime" if kind == "diver" else "tar:grime", rnd, (6, 12), ("up",))
    fill(two, "body", s["trim"] if kind == "diver" else "tar:grime", rnd, (9, 12), ("up", "down"))
    fill(two, "leg", s["cloth"], rnd, (0, 11), ("down",))
    if kind == "diver":
        for x in range(16):
            for y in (25, 26):
                two.putpixel((x, y), RAMP["brass"][4 if y == 25 else 2] + (255,))
        fill(two, "leg", s["hard"], rnd, (7, 11), ("up", "down"))
    return one, two


class _Doll:
    def __init__(self, atlas):
        self.atlas, self.boxes = atlas, []

    def add(self, part, o, grow):
        _, _, w, h, d = BOXES[part]
        uv = {f: {"uv": [x, y], "uv_size": [a, b]} for f, (x, y, a, b) in rects(part).items()}
        self.boxes.append(("root", {"origin": [o[0] - grow, o[1] - grow, o[2] - grow], "size": [w + 2 * grow, h + 2 * grow, d + 2 * grow], "uv": uv}))


def doll(kind):
    one, two = sheets(kind)
    a, b = _Doll(two), _Doll(one)
    a.add("body", (-4, 12, -2), .5)
    for x in (-4, 0):
        a.add("leg", (x, 0, -2), .5)
        b.add("leg", (x, 0, -2), 1)
    b.add("body", (-4, 12, -2), 1)
    b.add("head", (-4, 24, -4), 1)
    for x in (-8, 4):
        b.add("arm", (x, 12, -2), 1)
    return render([a, b], 5.4, (240, 220), mid=16)


SLOTS = {  # item: (slot, sheet, geometry, layer variable)
    "head": ("slot.armor.head", 0, "helmet", "helmet"), "chest": ("slot.armor.chest", 0, "chestplate", "chest"),
    "legs": ("slot.armor.legs", 1, "leggings", "leg"), "feet": ("slot.armor.feet", 0, "boots", "boot"),
}
PIECES = {  # item: (set, slot, protection, durability)
    "oilskin_hood": ("oilskin", "head", 1, 90), "oilskin_coat": ("oilskin", "chest", 3, 130),
    "oilskin_trousers": ("oilskin", "legs", 2, 120), "oilskin_boots": ("oilskin", "feet", 1, 100),
    "diver_helm": ("diver", "head", 3, 240), "diver_plate": ("diver", "chest", 7, 340),
    "diver_greaves": ("diver", "legs", 5, 320), "diver_boots": ("diver", "feet", 3, 270),
}
