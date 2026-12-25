"""Small model kit for the shadow army: boxes -> geometry + painted HD texture + preview render.

Coordinates are the ones of Bedrock .geo.json files: 16 units = 1 block, the
entity looks towards -z and its right hand is at -x.
"""
import math, zlib
import numpy as np
from PIL import Image

DENSITY = 2  # texture pixels per model unit ("HD": vanilla is 1)


# ------------------------------------------------------------------ model
class Box:
    def __init__(s, x, y, z, w, h, d, mat="armor", rot=(0, 0, 0), piv=None, dec=(), only=None, inflate=0):
        s.o, s.s, s.mat, s.rot, s.dec, s.only, s.inflate = (x, y, z), (w, h, d), mat, rot, tuple(dec), only, inflate
        s.piv = piv or (x + w / 2, y + h / 2, z + d / 2)

    def mirror(s):
        b = Box(-s.o[0] - s.s[0], s.o[1], s.o[2], *s.s, s.mat, (s.rot[0], -s.rot[1], -s.rot[2]), (-s.piv[0], s.piv[1], s.piv[2]), s.dec, s.only, s.inflate)
        b.flip = not getattr(s, "flip", False)
        return b


class Bone:
    def __init__(s, name, parent, piv, rot=(0, 0, 0)):
        s.name, s.parent, s.piv, s.rot, s.boxes = name, parent, piv, rot, []


class Model:
    def __init__(s, name, pal, bounds=(3, 3, 1.2)):
        s.name, s.pal, s.bounds, s.bones = name, pal, bounds, {}
        s.bone("root", None, (0, 0, 0))

    def bone(s, name, parent, piv, rot=(0, 0, 0)):
        s.bones[name] = Bone(name, parent, piv, rot)
        return s.bones[name]

    def add(s, bone, *boxes):
        s.bones[bone].boxes += boxes

    def both(s, *boxes, bone="body"):
        """Adds the boxes and their mirror image to one bone."""
        s.add(bone, *boxes, *[b.mirror() for b in boxes])

    def limbs(s, right, left, *boxes):
        """Boxes of the right limb, mirrored to the left one."""
        s.add(right, *boxes)
        s.add(left, *[b.mirror() for b in boxes])

    def pair(s, right, left, parent, piv, rot=(0, 0, 0), parents=None):
        pr, pl = parents or (parent, parent)
        s.bone(right, pr, piv, rot)
        s.bone(left, pl, (-piv[0], piv[1], piv[2]), (rot[0], -rot[1], -rot[2]))


FACES = ("north", "south", "east", "west", "up", "down")


def face_size(b, f):
    w, h, d = b.s
    return {"north": (w, h), "south": (w, h), "east": (d, h), "west": (d, h), "up": (w, d), "down": (w, d)}[f]


def corners(b, f):
    """Origin (top-left of the picture), u and v vectors in model space.
    "east" is the entity's right side (-x), as Blockbench exports it."""
    i = b.inflate
    x, y, z = (o - i for o in b.o)
    w, h, d = (q + 2 * i for q in b.s)
    return {
        "north": ((x, y + h, z), (w, 0, 0), (0, -h, 0)),
        "south": ((x + w, y + h, z + d), (-w, 0, 0), (0, -h, 0)),
        "east": ((x, y + h, z + d), (0, 0, -d), (0, -h, 0)),
        "west": ((x + w, y + h, z), (0, 0, d), (0, -h, 0)),
        "up": ((x, y + h, z + d), (w, 0, 0), (0, 0, -d)),
        "down": ((x, y, z), (w, 0, 0), (0, 0, d)),
    }[f]


# ------------------------------------------------------------------ painting
def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def ramp(cols, t):
    """Piecewise colour gradient, t in 0..1."""
    t = np.clip(t, 0, 1) * (len(cols) - 1)
    i = np.minimum(t.astype(int), len(cols) - 2)
    c = np.array([rgb(q) for q in cols])
    return c[i] + (c[i + 1] - c[i]) * (t - i)[..., None]


def noise(rng, w, h, cell):
    gw, gh = int(w / cell) + 3, int(h / cell) + 3
    g = rng.random((gh, gw))
    y, x = np.mgrid[0:h, 0:w] / cell
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    a = g[yi, xi] * (1 - fx) + g[yi, xi + 1] * fx
    b = g[yi + 1, xi] * (1 - fx) + g[yi + 1, xi + 1] * fx
    return a * (1 - fy) + b * fy


LIGHT = {"up": 1.18, "north": 1.0, "south": .86, "east": .8, "west": .8, "down": .5}


def paint(mat, w, h, face, pal, seed, dec):
    """RGBA picture (h, w, 4) of one face."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:h, 0:w].astype(float)
    u, v = (x + .5) / w, (y + .5) / h
    a = np.full((h, w), 255.0)
    fine, soft = rng.random((h, w)), noise(rng, w, h, 5)
    light = LIGHT[face]
    side = face not in ("up", "down")
    edge = np.minimum(np.minimum(x, w - 1 - x), np.minimum(y, h - 1 - y))
    kind, _, opt = mat.partition(":")
    if kind in ("armor", "plate", "dark"):
        c = pal[kind]
        t = (.72 - .5 * v if side else .7) + (soft - .5) * .28 + (fine - .5) * .08
        col = ramp(c, t * light)
        if min(w, h) >= 5:
            rim = (y == 0) if side else edge == 0
            if side: col[x == 0] = ramp(pal["rim"], np.full((x == 0).sum(), .28 * light))
            low = (y == h - 1) | (x == w - 1)
            col[rim] = ramp(pal["rim"], np.full(rim.sum(), .55 + .35 * light - .2))
            col[low & ~rim] *= .45
        if min(w, h) >= 11 and side:
            inner = (edge == 3)
            col[inner] = col[inner] * .5
            hi = (edge == 4) & (y < h / 2)
            col[hi] = col[hi] * 1.25 + 8
        # scratches
        for _ in range(int(w * h / 160)):
            sx, sy, n = rng.integers(0, w), rng.integers(0, h), rng.integers(2, 5)
            for k in range(n):
                if 0 < sx + k < w - 1 and 0 < sy - k < h - 1: col[sy - k, sx + k] = col[sy - k, sx + k] * 1.3 + 6
    elif kind == "flesh":
        t = .55 - .3 * v + (soft - .5) * .6 + (fine - .5) * .1
        col = ramp(pal["flesh"], t * light)
        if side and w > 6: col *= (1 - .45 * np.abs(u - .5) ** 1.5 * 2)[..., None]
    elif kind == "chitin":
        seg = 7
        s = (y % seg) / seg if side else (x % seg) / seg
        t = .75 - .55 * s + (soft - .5) * .2
        gloss = np.exp(-((u - .3) / .1) ** 2) * .35 if side else 0
        col = ramp(pal["chitin"], (t + gloss) * light)
        if side: col[(y % seg) == 0] = ramp(pal["rim"], np.full(((y % seg) == 0).sum(), .7 * light))
        col[edge == 0] *= .7
    elif kind == "fur":
        streak = noise(rng, w, h, 1.6) * .6 + np.repeat(rng.random((1, w)), h, 0) * .4
        tuft = noise(rng, w, h, 4)
        col = ramp(pal["fur"], (.25 + .6 * streak * (.6 + tuft * .7) - .2 * v) * light)
    elif kind == "cloth":
        fold = .5 + .5 * np.sin(u * w * .62 + soft * 2.2)
        col = ramp(pal["cloth"], (.2 + .55 * fold - .2 * v + (fine - .5) * .08) * (light if side else .9))
        if side:
            col[(x == 0) | (x == w - 1)] = ramp(pal["trim"], np.full(((x == 0) | (x == w - 1)).sum(), .5))
        if opt == "rag" and side:  # torn hem that dissolves into the aura
            cut = h * (.80 + .2 * noise(rng, w, 1, 2.2)[0] - .1 * rng.random(w))
            a[y > cut[None, :]] = 0
            near = np.clip((y - cut[None, :] + h * .16) / (h * .16), 0, 1) * (a > 0)
            col = col + (rgb(pal["glow"][1]) - col) * (near * .55)[..., None]
    elif kind == "flame":  # aura: tongues of shadow fire, open at the top
        top = h * (.08 + .62 * np.abs(noise(rng, w, 1, 3.2)[0] * 2 - 1) ** .8)
        k = np.abs(u - .5) * 2
        top = np.maximum(top, (h * k ** 3 * .8)[0])
        t = np.clip((y - top[None, :]) / (h - top[None, :]), -1, 1)
        a[t < 0] = 0
        a[(t < .28) & ((x + y) % 2 == 0)] = 0
        a[(t < .10) & (fine < .5)] = 0
        if opt == "back":  # also torn at the bottom, floats behind the shoulders
            low = h * (.62 + .38 * noise(rng, w, 1, 3)[0] * (1 - k[0] ** 2))
            a[y > low[None, :]] = 0
            a[(y > low[None, :] - 3) & ((x + y) % 2 == 0)] = 0
        col = ramp([pal["glow"][2], pal["glow"][1], pal["glow"][0], pal["dark"][0]], np.clip(t * 1.05 + (soft - .5) * .3, 0, 1))
    elif kind == "plume":
        streak = np.repeat(rng.random((1, w)), h, 0)
        col = ramp(pal["plume"], (.95 - .75 * v) * (.55 + .6 * streak) + (fine - .5) * .1)
        if opt == "rag":
            cut = h * (.72 + .28 * rng.random(w))
            a[y > cut[None, :]] = 0
    elif kind == "blade":
        k = np.abs(v - .5) * 2 if w >= h else np.abs(u - .5) * 2
        col = ramp(pal["blade"], .25 + .3 * (1 - k) + (soft - .5) * .15)
        m = k > (.72 if min(w, h) >= 5 else .4)
        col[m] = ramp(pal["glow"], .45 + .5 * soft)[m]
        if min(w, h) >= 5:  # rune line
            m = (k < .16) & (((x if w >= h else y) // 3) % 3 != 0)
            col[m] = rgb(pal["glow"][1])
    elif kind == "glow":
        k = np.maximum(np.abs(u - .5), np.abs(v - .5)) * 2
        col = ramp(pal["glow"], 1.05 - .6 * k + (soft - .5) * .3)
    elif kind == "crystal":
        d = (u * 1.3 + v * .9 + soft * .25)
        col = ramp(pal["crystal"], (np.floor((d * 3) % 3) / 3 + .25 * (1 - v)) * (.6 + .5 * light))
        col[(x == 0) | (y == 0)] = rgb(pal["crystal"][-1])
    elif kind == "bone":
        col = ramp(pal["bone"], (.75 - .45 * v + (soft - .5) * .5 + (fine - .5) * .1) * light)
    elif kind == "trim":
        col = ramp(pal["trim"], (.8 - .4 * v + (fine - .5) * .15) * light)
        col[(y == h - 1)] *= .5
    elif kind == "slash":  # crescent of light around the top centre of the picture (the entity)
        r = np.hypot((u - .5) * w, v * h) / h
        ang = np.abs(np.arctan2((u - .5) * w, v * h)) / (np.pi / 2)  # 0 = straight ahead, 1 = to the side
        thick = .30 * np.clip(1 - (ang / .92) ** 2, 0, 1)
        t = (r - (1 - thick)) / np.maximum(thick, 1e-6)
        col = ramp([pal["glow"][0], pal["glow"][1], pal["glow"][2], "ffffff"], t)
        a[(t < 0) | (r > 1) | (ang > .92)] = 0
        a[(t < .35) & ((x + y) % 2 == 0)] = 0
        if opt == "claw": a[(np.floor(t * 6) % 2) == 1] = 0
    elif kind == "wing":
        half = np.sin(np.pi * np.clip(u, 0, 1) ** .75) ** .7 * .48 + .02  # insect wing, root at u=0
        r = np.abs(v - .5) / half
        col = ramp([pal["dark"][2], pal["glow"][0], pal["glow"][1]], .15 + .55 * u + (soft - .5) * .5)
        a[(r < .8) & ((x + 2 * y) % 4 == 0)] = 0
        vein = np.zeros_like(r, bool)
        for q in (-.62, -.2, .25, .66): vein |= np.abs((v - .5) - q * half) * h < .55
        vein |= (np.abs((u * 7 + v * 1.5) % 1 - .5) < .07) & (r < .9)
        col[vein] = ramp(pal["glow"], np.full(vein.sum(), .62))
        col[(r > .84)] = ramp(pal["glow"], np.full((r > .84).sum(), .85))
        a[r > 1] = 0
    else:
        raise KeyError(mat)
    # glowing cracks
    if opt == "crack":
        for _ in range(max(1, int(w * h / 220))):
            cx, cy = rng.integers(1, max(2, w - 1)), rng.integers(1, max(2, h - 1))
            for k in range(int(6 + max(w, h) * .4)):
                if 0 <= cx < w and 0 <= cy < h:
                    col[cy, cx] = rgb(pal["glow"][2 if k % 4 else 1])
                    for ax, ay in ((1, 0), (-1, 0)):
                        if 0 <= cx + ax < w: col[cy, cx + ax] = col[cy, cx + ax] * .6 + rgb(pal["glow"][0]) * .4
                cx += rng.integers(-1, 2); cy += 1
    # decals: (face, x0, y0, x1, y1 as fractions, colour or None=erase, halo)
    for d in dec:
        if d[0] != face: continue
        x0, y0, x1, y1 = d[1] * w, d[2] * h, d[3] * w, d[4] * h
        slant = d[7] if len(d) > 7 else 0
        yy = y + .5 - slant * (np.abs(u - .5) * 2 - .5) * h
        inside = (x + .5 > x0) & (x + .5 < x1) & (yy > y0) & (yy < y1)
        if d[5] is None:
            a[inside] = 0; continue
        c = pal[d[5]] if isinstance(d[5], str) and d[5] in pal else d[5]
        c = rgb(c[-1] if isinstance(c, (list, tuple)) else c)
        if len(d) > 6 and d[6]:
            dx = np.maximum(np.maximum(x0 - x - .5, x + .5 - x1), 0); dy = np.maximum(np.maximum(y0 - yy, yy - y1), 0)
            g = np.exp(-np.hypot(dx, dy) / d[6])[..., None] * .75
            col = col * (1 - g) + rgb(pal["glow"][1]) * g
        col[inside] = c
        core = inside & (np.abs(yy - (y0 + y1) / 2) < max(.6, (y1 - y0) * .2)) if d[5] == "eye" else None
        if core is not None: col[core] = 255 - (255 - c) * .35
    return np.dstack([np.clip(col, 0, 255), a]).astype(np.uint8)


# ------------------------------------------------------------------ packing + export
def build(model):
    """Paints and packs every face. Returns (geometry dict, texture image, faces for the preview)."""
    pics, uses = {}, []
    for bone in model.bones.values():
        for bi, b in enumerate(bone.boxes):
            for f in FACES:
                w, h = face_size(b, f)
                if not w or not h or (b.only and f not in b.only): continue
                k = 1 if b.mat.startswith("slash") else DENSITY
                pw, ph = max(1, round(w * k)), max(1, round(h * k))
                flip = getattr(b, "flip", False)
                src = {"east": "west", "west": "east"}.get(f, f) if flip else f
                key = (b.mat, pw, ph, src, b.dec)
                pics.setdefault(key, None)
                uses.append((bone, b, f, key, flip))
    for k in pics:
        pics[k] = paint(k[0], k[1], k[2], k[3], model.pal, zlib.crc32(repr((model.name,) + k).encode()), k[4])
    size = None
    for W, H in ((128, 128), (256, 128), (256, 256), (512, 256), (512, 512)):
        pos, x, y, row = {}, 0, 0, 0
        for k in sorted(pics, key=lambda k: (-k[2], -k[1], repr(k))):
            if x + k[1] > W: x, y, row = 0, y + row, 0
            if k[1] > W or y + k[2] > H: break
            pos[k] = (x, y); x += k[1]; row = max(row, k[2])
        if len(pos) == len(pics): size = (W, H); break
    assert size, f"{model.name}: texture too big"
    img = np.zeros((size[1], size[0], 4), np.uint8)
    for k, (x, y) in pos.items(): img[y:y + k[2], x:x + k[1]] = pics[k]
    r = lambda v: round(v, 3) + 0.0
    cubes, faces = {}, []
    for bone, b, f, key, flip in uses:
        x, y = pos[key]; w, h = key[1], key[2]
        uv, us = [x, y], [w, h]
        if flip: uv, us = [x + w, y], [-w, h]
        c = cubes.setdefault(id(b), (bone, b, {}))[2]
        c[f] = {"uv": [r(v / DENSITY) for v in uv], "uv_size": [r(v / DENSITY) for v in us]}
        faces.append((bone, b, f, pics[key][:, ::-1] if flip else pics[key]))
    out = []
    for bone in model.bones.values():
        j = {"name": bone.name}
        if bone.parent: j["parent"] = bone.parent
        j["pivot"] = [r(v) for v in bone.piv]
        if any(bone.rot): j["rotation"] = [r(v) for v in bone.rot]
        cs = []
        for b in bone.boxes:
            q = {"origin": [r(v) for v in b.o], "size": [r(v) for v in b.s]}
            if b.inflate: q["inflate"] = b.inflate
            if any(b.rot): q["pivot"], q["rotation"] = [r(v) for v in b.piv], [r(v) for v in b.rot]
            q["uv"] = cubes[id(b)][2]
            cs.append(q)
        if cs: j["cubes"] = cs
        out.append(j)
    bw, bh, by = model.bounds
    geo = {"format_version": "1.12.0", "minecraft:geometry": [{"description": {
        "identifier": f"geometry.sl.s_{model.name}", "texture_width": size[0] // DENSITY, "texture_height": size[1] // DENSITY,
        "visible_bounds_width": bw, "visible_bounds_height": bh, "visible_bounds_offset": [0, by, 0]}, "bones": out}]}
    return geo, Image.fromarray(img, "RGBA"), faces


# ------------------------------------------------------------------ preview (orthographic software renderer)
def rmat(rot):
    x, y, z = (math.radians(v) for v in (-rot[0], rot[1], -rot[2]))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]))


def bone_matrices(model, pose=None):
    out = {}
    def get(n):
        if n in out: return out[n]
        b = model.bones[n]; p = np.array(b.piv, float)
        extra, move, scale = (pose or {}).get(n, ((0, 0, 0), (0, 0, 0), (1, 1, 1)))
        R = rmat([a + e for a, e in zip(b.rot, extra)]) @ np.diag(np.array(scale, float)); t = p - R @ p + np.array(move, float)
        if b.parent: PR, Pt = get(b.parent); R, t = PR @ R, PR @ t + Pt
        out[n] = R, t
        return out[n]
    for n in model.bones: get(n)
    return out


def render(model, faces, size=(300, 380), scale=6.5, yaw=30, pitch=14, center=(0, 20, 0), pose=None, bg=((38, 42, 60), (16, 17, 28))):
    """Entity seen from the front, turned by yaw. Returns an RGB image."""
    W, H = size
    t = np.linspace(0, 1, H)[:, None, None]
    img = np.repeat(np.array(bg[0]) * (1 - t) + np.array(bg[1]) * t, W, 1).astype(float) if bg else np.zeros((H, W, 3))
    z = np.full((H, W), 1e9)
    cy, sy, cp, sp = (f(math.radians(q)) for q in (yaw, pitch) for f in (math.cos, math.sin))
    view = np.array([[1, 0, 0], [0, cp, sp], [0, -sp, cp]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    mats = bone_matrices(model, pose); c0 = np.array(center, float)
    for bone, b, f, pic in faces:
        R, tr = mats[bone.name]; Rb = rmat(b.rot); p = np.array(b.piv, float)
        o, eu, ev = (np.array(q, float) for q in corners(b, f))
        o = R @ (Rb @ (o - p) + p) + tr; eu, ev = R @ Rb @ eu, R @ Rb @ ev
        o, eu, ev = view @ (o - c0), view @ eu, view @ ev
        ox, oy = W / 2 + o[0] * scale, H / 2 - o[1] * scale
        a, c, b_, d = eu[0] * scale, -eu[1] * scale, ev[0] * scale, -ev[1] * scale
        det = a * d - b_ * c
        if abs(det) < 1e-6: continue
        xs, ys = [ox, ox + a, ox + b_, ox + a + b_], [oy, oy + c, oy + d, oy + c + d]
        x0, x1, y0, y1 = max(0, int(min(xs))), min(W, int(max(xs)) + 2), max(0, int(min(ys))), min(H, int(max(ys)) + 2)
        if x0 >= x1 or y0 >= y1: continue
        py, px = np.mgrid[y0:y1, x0:x1]; dx, dy = px + .5 - ox, py + .5 - oy
        u, v = (dx * d - dy * b_) / det, (dy * a - dx * c) / det
        ok = (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
        ph, pw = pic.shape[:2]
        tex = pic[np.clip((v * ph).astype(int), 0, ph - 1), np.clip((u * pw).astype(int), 0, pw - 1)]
        depth = o[2] + u * eu[2] + v * ev[2]
        ok &= (tex[..., 3] > 127) & (depth < z[y0:y1, x0:x1])
        z[y0:y1, x0:x1][ok] = depth[ok]; img[y0:y1, x0:x1][ok] = tex[ok][:, :3]
    return Image.fromarray(img.clip(0, 255).astype(np.uint8))
