"""Small model kit: boxes with painted materials -> Bedrock geometry + texture atlas."""
import math
import random
from PIL import Image

RAMPS = {  # dark -> light, hue drifts from cold shadow to warm light
    "wood":   ["#2e2322", "#46342c", "#5f4736", "#7a5d44", "#937556", "#ab8f6c"],
    "pale":   ["#4b433f", "#6b5f54", "#8a7c6a", "#a89980", "#c2b597", "#d8cdb0"],
    "bark":   ["#231d20", "#352b2a", "#493a33", "#5c4a3e", "#70594a", "#856b57"],
    "iron":   ["#23262d", "#353a42", "#4a5059", "#626971", "#7e858a", "#a0a5a4"],
    "rust":   ["#34201f", "#532c22", "#753c26", "#96502c", "#b36a38", "#cb8a50"],
    "verdi":  ["#1c3336", "#25484a", "#30605e", "#417a74", "#5d9589", "#84b0a0"],
    "tar":    ["#131218", "#1c1b22", "#28272e", "#36353b", "#4a4849", "#6b6761"],
    "shale":  ["#2b2f39", "#3c424d", "#505863", "#676f78", "#80878c", "#9da2a1"],
    "bloom":  ["#3a2124", "#5d2f2a", "#8a4631", "#b0633b", "#cf8850", "#e6b377"],
    "brine":  ["#6f7f92", "#8fa1ae", "#aebdc3", "#cad5d5", "#e2e8e3", "#f6f7ef"],
    "brass":  ["#4a3322", "#6f4e2a", "#977034", "#bd9443", "#dbb75d", "#f0d98a"],
    "rope":   ["#4e4030", "#6b5a40", "#8a7753", "#a89368", "#c2ae82", "#d6c69e"],
    "signal": ["#5a2119", "#86301d", "#b54723", "#d8662c", "#ea8a45", "#f4b173"],
    "steel":  ["#262c38", "#3b4553", "#566371", "#788692", "#9fabb2", "#cbd3d4"],
    "cloth":  ["#4d4a48", "#6c6760", "#8d877a", "#aca592", "#c8c1ab", "#ded9c5"],
}


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


RAMP = {k: [rgb(c) for c in v] for k, v in RAMPS.items()}
FACE_LIGHT = {"up": .7, "north": 0, "south": 0, "east": -.35, "west": -.35, "down": -1.2}


def blotch(w, h, rnd, step=3):
    """Low-frequency value noise: patches, not static."""
    gw, gh = w // step + 2, h // step + 2
    g = [[rnd.random() for _ in range(gw)] for _ in range(gh)]
    out = []
    for y in range(h):
        row = []
        for x in range(w):
            fx, fy = x / step, y / step
            i, j, a, b = int(fx), int(fy), fx % 1, fy % 1
            row.append((g[j][i] * (1 - a) + g[j][i + 1] * a) * (1 - b)
                       + (g[j + 1][i] * (1 - a) + g[j + 1][i + 1] * a) * b)
        out.append(row)
    return out


def paint(w, h, mat, face, rnd):
    """mat = 'ramp[:style[:arg]]'. Styles: plank, plate, rock, band, coil, plain, stripe, grime, drip"""
    ramp, style, arg = (mat.split(":") + ["plain", ""])[:3] if ":" in mat else (mat, "plain", "")
    if mat.count(":") == 1:
        style, arg = mat.split(":")[1], ""
    R = RAMP[ramp]
    im = Image.new("RGBA", (w, h))
    n, n2 = blotch(w, h, rnd), blotch(w, h, rnd, 4)
    light = FACE_LIGHT[face]
    side = face not in ("up", "down")
    for y in range(h):
        for x in range(w):
            v, C = 2.6 + light, R
            edge = (y == 0 and h > 2) - (y == h - 1 and h > 2)
            if style == "plank":
                along, across = (x, y) if (w >= h) != (arg == "v") else (y, x)
                k = across // 4
                v += [0, .5, -.35, .2][(k * 3 + 1) % 4] + (n[y][x] - .5) * .9
                if across % 4 == 3 and min(w, h) > 4:
                    v -= 1.4
                elif (along * 7 + k * 5) % 13 == 0:
                    v -= .6
                v += edge * .5
            elif style == "rock":
                v += (n[y][x] - .5) * 3.4 + edge * .7
                if abs(n2[y][x] - .5) < .035:
                    v -= 1.1
            elif style in ("plate", "drip", "grime"):
                v += (n[y][x] - .5) * .8 + edge * .9
                if side and w > 6 and h > 6 and x in (1, w - 2) and y % 4 == 2:
                    v += 1.3
                rusty = n2[y][x] + (y / h - .5) * (.5 if style == "drip" else .15)
                if style != "grime" and rusty > (.70 if style == "drip" else .76):
                    C, v = RAMP["rust"], v + .2
                elif style == "grime" and rusty < .33:
                    v -= .9
            elif style == "band":
                v += [.9, 0, -.8][y % 3] + (n[y][x] - .5) * .6
            elif style == "coil":
                v += .9 if (x + y) % 3 == 0 else (-.7 if (x + y) % 3 == 1 else 0)
            elif style == "stripe":
                C = R if ((x + y) // 3) % 2 == 0 else RAMP["tar"]
                v += edge * .5 + (n[y][x] - .5) * .8
            else:
                v += (n[y][x] - .5) * 1.1 + edge * .7
            im.putpixel((x, y), C[max(0, min(5, round(v)))] + (255,))
    return im


class Model:
    def __init__(self, name, seed, size=64):
        self.name, self.rnd, self.size = name, random.Random(seed), size
        self.boxes, self.bones = [], {"root": {"pivot": [0, 0, 0]}}
        self.atlas = Image.new("RGBA", (size, size))
        self.x = self.y = self.row = 0
        self.cache = {}

    def bone(self, name, pivot, parent="root"):
        self.bones[name] = {"pivot": pivot, "parent": parent}

    def place(self, img, key):
        if key in self.cache:
            return self.cache[key]
        w, h = img.size
        if self.x + w > self.size:
            self.x, self.y, self.row = 0, self.y + self.row, 0
        assert self.y + h <= self.size, f"{self.name}: atlas full"
        self.atlas.paste(img, (self.x, self.y))
        self.cache[key] = (self.x, self.y)
        self.x, self.row = self.x + w, max(self.row, h)
        return self.cache[key]

    def box(self, o, s, mat, rot=None, faces=None, bone="root", pivot=None):
        """o = min corner, s = size (block space, x/z centred on 0). faces overrides per side."""
        faces, uv = faces or {}, {}
        dims = {"north": (s[0], s[1]), "south": (s[0], s[1]), "east": (s[2], s[1]),
                "west": (s[2], s[1]), "up": (s[0], s[2]), "down": (s[0], s[2])}
        for f, (w, h) in dims.items():
            m = faces.get(f, mat)
            if m is None:
                continue
            w, h = max(1, math.ceil(w)), max(1, math.ceil(h))
            group = "ns" if f in ("north", "south") else "ew" if f in ("east", "west") else f
            key = (group, w, h, m)
            u = self.place(self.cache.get(key) and Image.new("RGBA", (1, 1)) or paint(w, h, m, f, self.rnd), key)
            uv[f] = {"uv": list(u), "uv_size": [w, h]}
        c = {"origin": list(o), "size": list(s), "uv": uv}
        if rot:
            c["pivot"] = pivot or [o[i] + s[i] / 2 for i in range(3)]
            c["rotation"] = rot
        self.boxes.append((bone, c))
        return self

    def geometry(self):
        bones = []
        for n, b in self.bones.items():
            e = {"name": n, **b}
            cubes = [c for bn, c in self.boxes if bn == n]
            if cubes:
                e["cubes"] = cubes
            bones.append(e)
        return {"description": {"identifier": f"geometry.hollow.{self.name}", "texture_width": self.size,
                                "texture_height": self.size, "visible_bounds_width": 3,
                                "visible_bounds_height": 3, "visible_bounds_offset": [0, 1, 0]},
                "bones": bones}


def render(models, scale=9, size=(200, 210), yaw=35, pitch=28, mid=7):
    """Tiny z-buffered preview, only used to look at the art."""
    W, H = size
    img, zb = Image.new("RGBA", size), {}
    cy, sy = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    cp, sp = math.cos(math.radians(pitch)), math.sin(math.radians(pitch))

    def view(p):
        x, y, z = -p[0], p[1] - mid, p[2]
        x, z = x * cy - z * sy, x * sy + z * cy
        return W / 2 + x * scale, H / 2 - (y * cp - z * sp * -1) * scale, z * cp - y * sp

    def turn(p, c):
        if "rotation" not in c:
            return p
        q = [p[i] - c["pivot"][i] for i in range(3)]
        rx, ry, rz = (math.radians(a) for a in c["rotation"])
        rx, ry = -rx, -ry
        q = [q[0], q[1] * math.cos(rx) - q[2] * math.sin(rx), q[1] * math.sin(rx) + q[2] * math.cos(rx)]
        q = [q[0] * math.cos(ry) + q[2] * math.sin(ry), q[1], -q[0] * math.sin(ry) + q[2] * math.cos(ry)]
        q = [q[0] * math.cos(rz) - q[1] * math.sin(rz), q[0] * math.sin(rz) + q[1] * math.cos(rz), q[2]]
        return [q[i] + c["pivot"][i] for i in range(3)]

    for m in models:
        for _, c in m.boxes:
            (a, b, d), (w, h, l) = c["origin"], c["size"]
            quads = {"north": ((a + w, b + h, d), (-w, 0, 0), (0, -h, 0)), "south": ((a, b + h, d + l), (w, 0, 0), (0, -h, 0)),
                     "west": ((a, b + h, d), (0, 0, l), (0, -h, 0)), "east": ((a + w, b + h, d + l), (0, 0, -l), (0, -h, 0)),
                     "up": ((a + w, b + h, d + l), (-w, 0, 0), (0, 0, -l)), "down": ((a, b, d), (w, 0, 0), (0, 0, l))}
            for f, uv in c["uv"].items():
                o, u, v = quads[f]
                n = int(max(abs(t) for t in u + v) * scale * 1.5) + 2
                shade = {"up": 1, "north": .86, "south": .86, "down": .5}.get(f, .7)
                p0 = view(turn(o, c))
                pu = view(turn([o[i] + u[i] for i in range(3)], c))
                pv = view(turn([o[i] + v[i] for i in range(3)], c))
                for i in range(n):
                    for j in range(n):
                        s, t = i / n, j / n
                        X, Y, Z = (p0[k] + (pu[k] - p0[k]) * s + (pv[k] - p0[k]) * t for k in range(3))
                        X, Y = int(X), int(Y)
                        if 0 <= X < W and 0 <= Y < H and Z < zb.get((X, Y), 1e9):
                            px = m.atlas.getpixel((uv["uv"][0] + int(s * uv["uv_size"][0]), uv["uv"][1] + int(t * uv["uv_size"][1])))
                            if px[3]:
                                zb[X, Y] = Z
                                img.putpixel((X, Y), tuple(int(q * shade) for q in px[:3]) + (255,))
    return img
