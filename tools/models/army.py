"""The 17 shadow soldiers. Each function returns a Model; names match the entity ids (sl:shadow_<name>)."""
import numpy as np

from core import Box as B, Model, rmat

VIOLET = ["3a1590", "8a4dff", "e2d0ff"]
BLUE = ["123a9c", "3f8cff", "cfeaff"]
ICE = ["0f5a96", "4fc8ff", "e6fbff"]
CRIMSON = ["6a0f3c", "e8305f", "ffd0d8"]
TOXIC = ["2a1a90", "9a4dff", "f0c8ff"]


def mix(a, b, t):
    return "".join(f"{round(int(a[i:i + 2], 16) * (1 - t) + int(b[i:i + 2], 16) * t):02x}" for i in (0, 2, 4))


def palette(glow=VIOLET, **kw):
    p = {
        "glow": glow, "eye": mix(glow[1], glow[2], .62),
        "armor": ["07070f", "131428", "24264a", "3d4274"],
        "plate": ["0a0a16", "1c1e3a", "34396a", "5a62a0"],
        "dark": ["040409", "0b0b18", "161730", "232548"],
        "rim": ["2a2e5c", "5a63ad", "a4b4f4"],
        "flesh": ["07060f", "15122b", "2a2350", "443a7a"],
        "chitin": ["06060f", "14132e", "2c2a5e", "5450a4"],
        "fur": ["05050c", "13132a", "2a2c58", "5059a0"],
        "cloth": ["05040c", "120f28", "241d4c", "3a3074"],
        "trim": ["241c50", "6250b4", "b4a4f4"],
        "plume": ["12072e", "4a1f9c", "9a5cff", "dcc4ff"],
        "blade": ["2a2f5a", "6a76b8", "c4d0ff"],
        "crystal": ["1a4a90", "4aa8e8", "a8ecff", "f0ffff"],
        "bone": ["2a2844", "6a6892", "b4b4d4", "e4e4f8"],
    }
    if glow is BLUE: p.update(trim=["14264e", "3a62b0", "9cc4ff"], plume=["081c4a", "1f55c8", "5ca4ff", "cfe8ff"])
    p.update(kw)
    return p


def eyes(y0, y1, x0=.12, x1=.40, halo=1.6, slant=0):
    """Two glowing eyes on the front of a head box."""
    return [("north", x0, y0, x1, y1, "eye", halo, slant), ("north", 1 - x1, y0, 1 - x0, y1, "eye", halo, slant)]


def chain(x, y, z, *segs):
    """Joined boxes: every segment (length, width, depth, rotation, material) starts where the last one ended."""
    out, p = [], np.array([x, y, z], float)
    for L, w, d, rot, mat in segs:
        out.append(B(p[0] - w / 2, p[1] - .3, p[2] - d / 2, w, L + .3, d, mat, rot, tuple(round(float(v), 3) for v in p)))
        p = p + rmat(rot) @ np.array([0, L, 0])
    return out


def spike(x, y, z, L, w, rot, mat="blade", bend=(0, 0, 0)):
    """Pointed spike made of two tapering pieces."""
    r2 = tuple(a + b for a, b in zip(rot, bend))
    return chain(x, y, z, (L * .55, w, w, rot, mat), (L * .5, w * .5, w * .5, r2, "crystal" if mat == "crystal" else "glow" if mat == "blade" else mat))


def human(m, leg=14, torso=13, chest=10, depth=6, hipx=2.5, arm=4, armlen=13, spread=5, lean=0):
    """Bones of a humanoid. Same names as before, so gear and the animations keep working."""
    top = leg + torso
    m.pair("rightLeg", "leftLeg", "root", (-hipx, leg, 0))
    m.bone("waist", "root", (0, leg, 0))
    m.bone("body", "waist", (0, leg, 0), (lean, 0, 0))
    m.bone("head", "body", (0, top, 0), (-lean, 0, 0))
    ax = chest / 2 + arm / 2
    m.pair("rightArm", "leftArm", "body", (-ax, top - 2, 0), (-lean * .5, 0, spread))
    hand = top - 1 - armlen
    m.pair("rightItem", "leftItem", None, (-ax, hand + 1, 1), parents=("rightArm", "leftArm"))
    m.bone("weapon", "rightArm", (-ax, hand + 1, 0))
    m.bone("cape", "body", (0, top - 1, depth / 2))
    m.bone("aura", "root", (0, 0, 0))
    m.top, m.leg, m.ax, m.hand, m.chest, m.depth, m.hipx = top, leg, ax, hand, chest, depth, hipx
    return m


def split(m, limb, low, y, z=0):
    """Knee / elbow: everything of the limb below y moves to a new bone that bends there."""
    b = m.bones[limb]
    m.bone(low, limb, (b.piv[0], y, z))
    m.bones[low].boxes = [q for q in b.boxes if q.o[1] + q.s[1] / 2 < y]
    b.boxes = [q for q in b.boxes if q.o[1] + q.s[1] / 2 >= y]
    for o in m.bones.values():
        if o.parent == limb and o.name != low and o.piv[1] < y: o.parent = low


def finish(m, name):
    """Adds the joints and the slash quad that every soldier shares."""
    if "rightLeg" in m.bones:
        knee = {"warden": 9.5}.get(name, round(m.leg * .5))
        elbow = {"enderman": m.hand + 13.5, "warden": m.hand + 10}.get(name, m.hand + (m.top - m.hand) * .5)
        for s in ("right", "left"):
            split(m, s + "Leg", s + "Shin", knee); split(m, s + "Arm", s + "Forearm", elbow)
    elif name in ("wolf", "ravager"):
        for i in range(4): split(m, f"leg{i}", f"leg{i}_low", 6.5 if name == "wolf" else 8, m.bones[f"leg{i}"].piv[2])
    reach, kind = SLASH.get(name, (0, ""))
    if reach:
        y = m.top - 5 if "rightLeg" in m.bones else 14
        m.bone("slash", "root", (0, y, 0)); m.add("slash", B(-reach, y, -reach, 2 * reach, 0, reach, "slash" + kind, only=("up",)))
    # parents first, as the game expects
    order, left = {}, dict(m.bones)
    while left:
        for n in [n for n, b in left.items() if b.parent in order or not b.parent]: order[n] = left.pop(n)
    m.bones = order
    return m


# length of the slash of light, and its style
SLASH = {"zombie": (28, ""), "husk": (30, ""), "drowned": (0, ""), "orc": (36, ""), "vindicator": (36, ""), "wither_skeleton": (42, ""),
         "enderman": (30, ":claw"), "warden": (34, ":claw"), "wolf": (22, ":claw"), "ravager": (40, ":claw"), "iron_golem": (42, "")}


def aura(m, w=20, h=9, back=None):
    """Shadow fire: two crossed planes at the feet and one behind the shoulders (3 quads)."""
    m.add("aura", B(-w / 2, 0, 0, w, h, 0, "flame", (0, 45, 0), only=("north",)), B(-w / 2, 0, 0, w, h, 0, "flame", (0, -45, 0), only=("north",)))
    if back:
        bw, y, bh, z = back
        m.add("body", B(-bw / 2, y, z, bw, bh, 0, "flame:back", (-8, 0, 0), only=("south",)))


def leg(m, w=4, mat="armor", greave="plate", knee=True, skirt=False):
    """Thigh, greave, boot and knee guard."""
    L, x = m.leg, -m.hipx - w / 2
    k = round(L * .5)
    m.limbs("rightLeg", "leftLeg",
            B(x, k - 1, -w / 2, w, L - k + 1, w, mat),
            B(x - .5, 2, -w / 2 - .5, w + 1, k - 2, w + 1, greave),
            B(x - .5, 0, -w / 2 - 2, w + 1, 2, w + 2.5, "dark"))
    if knee:
        m.limbs("rightLeg", "leftLeg", B(x + .5, k - 1.5, -w / 2 - 1.5, w - 1, 3.5, 1.5, greave, (-12, 0, 0)))
    if skirt:
        m.limbs("rightLeg", "leftLeg", B(x - 1, L - 6, -w / 2 - 1, 1, 6, w + 2, greave, (0, 0, 8)))


def arm(m, w=4, mat="armor", bracer="plate", hand="dark"):
    x, t, h = -m.ax - w / 2, m.top, m.hand
    mid = h + (t - h) * .5
    m.limbs("rightArm", "leftArm",
            B(x, mid, -w / 2, w, t - mid, w, mat),
            B(x - .5, h + 2, -w / 2 - .5, w + 1, mid - h - 1, w + 1, bracer),
            B(x + .25, h, -w / 2 + .25, w - .5, 2.5, w - .5, hand))


def torso(m, mat="armor", chest="plate", core=True, crack=False):
    """Waist, breastplate with a glowing core line, belt."""
    L, T, W, D = m.leg, m.top, m.chest, m.depth
    ch = round((T - L) * .55)
    dec = [("north", .46, .18, .54, .82, "eye", 2.2)] if core else []
    m.add("body",
          B(-W / 2 + 1, L, -D / 2 + .5, W - 2, T - L - ch + 1, D - 1, mat),
          B(-W / 2, T - ch, -D / 2, W, ch, D, chest + (":crack" if crack else ""), dec=dec),
          B(-W / 2 + .5, L - 1, -D / 2, W - 1, 2.5, D, "trim"))


def pauldron(m, w=7, h=4, d=7, mat="plate", spikes=1, layers=2):
    x, y = -m.ax - w / 2 - .5, m.top - h + 2
    m.limbs("rightArm", "leftArm", B(x, y, -d / 2, w, h, d, mat, (0, 0, -10)))
    if layers > 1:
        m.limbs("rightArm", "leftArm", B(x - .5, y - 2.2, -d / 2 + .5, w - 1.5, 3, d - 1, "armor", (0, 0, -4)))
    for i in range(spikes):
        z = 0 if spikes == 1 else -d / 2 + 1 + i * (d - 2) / (spikes - 1)
        m.limbs("rightArm", "leftArm", *spike(x + 1.2, y + h - 1, z, 6.5, 2, (0, 0, -34), bend=(0, 0, 16)))


def cape(m, w=12, h=20, mat="cloth:rag", ang=7):
    t, z = m.top - 1, m.depth / 2 + .6
    m.bones["cape"].piv = (0, t, z); m.bones["cape"].rot = (ang, 0, 0)
    m.add("cape", B(-w / 2, t - h, z, w, h, .5, mat))


def sword(m, L=22, w=3, mat="blade", guard="trim", ang=28):
    """Blade pointing forward and down from the right hand."""
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (ang, 0, 0)
    m.add("weapon", B(x - .5, y - .5, -2, 1, 1, 6, "dark"), B(x - 1, y - 3, -3, 2, 6, 1.2, guard),
          B(x - .4, y - w / 2, -3 - L, .8, w, L, mat), B(x - .3, y - w / 2 + .4, -3 - L - 2, .6, w - 1.4, 2, "glow"))


def bow(m, mat="trim", glow=True):
    """War bow in the right hand, held level so that it stands upright when the arm is raised.
    It replaces the vanilla bow item (see render controller)."""
    x, y = -m.ax, m.hand + 1
    m.bone("bow", "rightArm", (x, y, 0), (90, 0, 0))
    m.add("bow", B(x - .6, y - 4, -2.4, 1.2, 8, 1.6, mat), B(x - .5, y + 3, -2.2, 1, 9, 1.4, mat, (-24, 0, 0), (x, y + 3.5, -1.5)),
          B(x - .5, y - 12, -2.2, 1, 9, 1.4, mat, (24, 0, 0), (x, y - 3.5, -1.5)))
    m.add("bow", B(x, y - 11.5, 2.1, 0, 23, .6, "glow", only=("east",)))


# ================================================================== infantry
def zombie():  # Shadow Soldier: the rank and file of the army
    m = human(Model("zombie", palette(BLUE)))
    leg(m, skirt=True); arm(m); torso(m); pauldron(m, 6.5, 4, 6.5)
    T = m.top
    m.add("head", B(-4, T, -4, 8, 8, 8, "armor", dec=[("north", .10, .44, .90, .60, "dark", 0), *eyes(.46, .58)]),
          B(-4.5, T + 5, -4.6, 9, 4, 9.2, "plate"), B(-.75, T + 3, -5.2, 1.5, 6, 1.2, "trim"),
          B(-.6, T + 8.5, -3.5, 1.2, 3, 8, "plume"), B(-1, T, -4.8, 2, 3, 1, "plate"))
    m.both(B(-5, T - .5, -4.4, 1.2, 5, 5, "plate"), bone="head")
    sword(m, 18, 2.6); aura(m, 18, 8, (16, 20, 10, 4))
    return m


def husk():  # hooded reaper with a curved blade
    m = human(Model("husk", palette(VIOLET)), arm=3.5, chest=9)
    leg(m, 3.6, "flesh", "armor"); arm(m, 3.5, "flesh", "dark", "bone"); torso(m, "cloth", "armor")
    T = m.top
    m.add("head", B(-3.5, T, -3.5, 7, 7, 7, "dark", dec=eyes(.40, .56, .14, .40, 2)),
          B(-4.6, T + 4.5, -5, 9.2, 4.5, 9.6, "cloth"), B(-4.6, T - 1, 1.5, 9.2, 6, 3.4, "cloth"), B(-2.5, T + 7, 2, 5, 3.5, 5, "cloth", (-28, 0, 0)))
    m.both(B(-4.7, T - 1, -4.4, 1.4, 6, 6.5, "cloth"), bone="head")
    m.both(B(-m.ax - 3, T - 1.5, -3.5, 6.5, 3, 7, "cloth", (0, 0, -14)))
    m.add("body", B(-5.2, m.leg - 7, -3.6, 10.4, 9, 7.2, "cloth:rag", only=("north", "south", "east", "west")))
    cape(m, 12, 22)
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (-16, 0, 0)
    m.add("weapon", B(x - .5, y - .5, -14, 1, 1, 26, "dark"), B(x - .4, y - 2, -16.5, .8, 5, 4, "trim"),
          *chain(x, y + 1, -14.5, (6, .8, 4, (155, 0, 0), "blade"), (6, .7, 3.2, (195, 0, 0), "blade"), (5.5, .6, 2.3, (222, 0, 0), "blade"), (4, .5, 1.3, (244, 0, 0), "glow")))
    aura(m, 20, 9, (18, 18, 12, 5))
    return m


def drowned():  # naga warrior with a trident
    m = human(Model("drowned", palette(ICE, flesh=["04101a", "0c2540", "1a4a70", "3a86a8"], trim=["0f3a5c", "2f88b4", "a0ecff"])), lean=8)
    leg(m, 4, "flesh", "chitin", False); arm(m, 4, "flesh", "chitin", "flesh"); torso(m, "flesh", "chitin")
    T = m.top
    m.add("head", B(-4, T, -5, 8, 7, 8, "flesh", dec=[*eyes(.30, .46, .08, .36, 1.8, .06), ("north", .18, .70, .82, .78, "eye", 1)]), B(-3, T - .5, -6.5, 6, 3, 2, "chitin"),
          B(-.3, T + 5, -4, .6, 7, 10, "crystal", (-12, 0, 0)))
    m.both(B(-9, T + 1.5, -1, 5, 5.5, .4, "crystal", (0, 28, 16)), B(-7.6, T - .5, -.6, 4, 4, .4, "crystal", (0, 28, 34)), bone="head")
    m.add("body", B(-.3, m.leg + 2, 3, .6, 11, 5, "crystal", (10, 0, 0)), B(-2, m.leg - 9, 2, 4, 10, 3, "chitin", (22, 0, 0)), B(-1.2, m.leg - 15, 6, 2.4, 9, 2, "crystal", (38, 0, 0)))
    m.limbs("rightArm", "leftArm", B(-m.ax - 5.5, m.hand + 4, -.3, 4, 6, .6, "crystal", (0, 0, -14)))
    pauldron(m, 6, 3.5, 6.5, "chitin", 1, 1)
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (18, 0, 0)
    m.add("weapon", B(x - .5, y - .5, -18, 1, 1, 30, "trim"), B(x - .6, y - 4, -19, 1.2, 8, 1.4, "trim"), B(x - .4, y - .6, -27, .8, 1.2, 8, "crystal"),
          B(x - .4, y + 2.8, -25, .8, 1.2, 6, "crystal"), B(x - .4, y - 4, -25, .8, 1.2, 6, "crystal"))
    aura(m, 18, 7)
    return m


def archer_body(m):
    leg(m, 3.6, "cloth", "armor", False); arm(m, 3.5, "cloth", "plate"); torso(m, "cloth", "armor")
    T = m.top
    m.add("body", B(1, T - 10, 3.2, 4, 12, 3.5, "trim", (0, 0, -24)))
    m.add("body", *[B(1.4 + i * 1.3, T + 1.5, 4 + (i % 2), .8, 4.5, .8, "glow", (0, 0, -24), (3, T - 4, 5)) for i in range(3)])


def skeleton():  # Shadow Archer: hooded ranger
    m = human(Model("skeleton", palette(BLUE)), chest=9, arm=3.5)
    archer_body(m); T = m.top
    m.add("head", B(-3.5, T, -3.5, 7, 7, 7, "bone", dec=[("north", .10, .32, .42, .60, "dark", 0), ("north", .58, .32, .90, .60, "dark", 0), *eyes(.38, .52, .18, .36, 1.6), ("north", .2, .8, .8, .86, "dark", 0)]),
          B(-4.4, T + 5, -4.8, 8.8, 3.6, 9.2, "cloth"), B(-4.4, T - 1, 1.2, 8.8, 6.4, 3.2, "cloth"), B(-1.6, T + 7, -5.6, 3.2, 2.2, 2, "trim", (20, 0, 0)))
    m.both(B(-4.6, T - 1, -4, 1.4, 6.5, 6, "cloth"), bone="head")
    pauldron(m, 5.5, 3, 6, "plate", 0, 2); cape(m, 9, 17); bow(m); aura(m, 17, 8)
    return m


def stray():  # Shadow Frost Archer: frozen armour, crystal crown
    m = human(Model("stray", palette(ICE, cloth=["040a14", "0c1f3c", "1a4068", "36749c"], bone=["2a4a6c", "6aa4c8", "b8e8fa", "f0ffff"], trim=["134a78", "3fa4d4", "c0f4ff"])), chest=9, arm=3.5)
    archer_body(m); T = m.top
    m.add("head", B(-3.5, T, -3.5, 7, 7, 7, "bone", dec=[("north", .10, .34, .42, .60, "dark", 0), ("north", .58, .34, .90, .60, "dark", 0), *eyes(.40, .54, .16, .38, 2)]),
          B(-4, T + 5, -4, 8, 2.5, 8, "plate"), *spike(0, T + 7, -3.6, 8, 2, (8, 0, 0), "crystal"))
    m.both(*spike(-2.8, T + 7, -3.4, 6, 1.6, (8, 0, -12), "crystal"), *spike(-3.8, T + 6.8, 0, 5, 1.6, (0, 0, -24), "crystal"), B(-4.4, T - 1, -2, 1.2, 6.5, 5.8, "cloth"), bone="head")
    m.limbs("rightArm", "leftArm", B(-m.ax - 2.5, T - 1, -2.5, 5, 2.5, 5, "plate", (0, 0, -12)), *spike(-m.ax - 1.4, T + .5, -.8, 8, 2, (0, 0, -34), "crystal"), *spike(-m.ax - .2, T + .8, 1, 6, 1.5, (-14, 0, -12), "crystal"))
    cape(m, 10, 19); bow(m, "crystal"); aura(m, 18, 8)
    return m


def ice_elf():  # tall elf with long hair and ears
    m = human(Model("ice_elf", palette(ICE, trim=["18406c", "4a9cd0", "c0f0ff"], flesh=["1a2448", "3a4c80", "6a86bc", "a8c8ec"], plume=["3a5c94", "88b4e0", "d0eeff", "ffffff"], cloth=["050a1a", "0e1d40", "1f3c70", "3c68a4"])), leg=16, torso=13, chest=9, arm=3.4, hipx=2.3)
    leg(m, 3.4, "cloth", "plate"); arm(m, 3.4, "cloth", "plate", "flesh"); torso(m, "cloth", "plate"); T = m.top
    m.add("head", B(-3.5, T, -3.5, 7, 7.5, 7, "flesh", dec=[*eyes(.40, .52, .12, .38, 1.6, -.08), ("north", .36, .78, .64, .83, "dark", 0)]),
          B(-3.9, T + 5.5, -4, 7.8, 2.8, 8, "plume"), B(-3.9, T - 9, 2.4, 7.8, 16, 1.8, "plume:rag"), B(-3.6, T + 5, -4.4, 7.2, 1, 1, "trim"), B(-.6, T + 5, -4.8, 1.2, 3.4, 1, "crystal"))
    m.both(B(-10, T + 3, -.8, 6.8, 2, 1.2, "flesh", (0, 18, 18)), B(-4.2, T - 5, -3, .8, 11, 3.4, "plume:rag"), bone="head")
    pauldron(m, 5.5, 3, 6, "plate", 1, 2); cape(m, 11, 22); bow(m, "trim")
    m.limbs("rightLeg", "leftLeg", B(-m.hipx - 2.6, m.leg - 9, -2.2, 1, 10, 5, "cloth:rag", (0, 0, 7)))
    aura(m, 18, 8)
    return m


def goblin():  # small, hunched, two daggers
    m = human(Model("goblin", palette(VIOLET)), leg=9, torso=11, chest=9, arm=3.4, armlen=12, lean=18)
    leg(m, 3.4, "flesh", "armor", False); arm(m, 3.4, "flesh", "armor", "flesh"); torso(m, "flesh", "armor", True); T = m.top
    m.add("head", B(-4.5, T - 1, -5.5, 9, 7.5, 8, "flesh", dec=[*eyes(.30, .48, .08, .38, 1.8, .10), ("north", .16, .72, .84, .82, "dark", 0), ("north", .22, .68, .28, .80, "bone", 0), ("north", .72, .68, .78, .80, "bone", 0)]),
          B(-1, T + 1, -7.5, 2, 2.6, 2.4, "flesh", (14, 0, 0)), B(-4.8, T + 4, -5.8, 9.6, 3.2, 8.6, "cloth"), B(-3, T + 6, 1, 6, 2.6, 4, "cloth", (-18, 0, 0)))
    m.both(B(-13, T + 1.5, -2, 9, 3.6, .8, "flesh", (0, 20, 14)), bone="head")
    m.add("body", B(-3.4, m.leg - 5, -3.4, 6.8, 6, .6, "cloth:rag"), B(-3.4, m.leg - 5, 2.8, 6.8, 6, .6, "cloth:rag"))
    pauldron(m, 5, 3, 5.5, "plate", 1, 1)
    m.add("weapon", B(-m.ax - .5, m.hand + .5, -2, 1, 1, 4, "dark"), B(-m.ax - .3, m.hand - .2, -11, .6, 2.4, 9, "blade"))
    m.bone("offweapon", "leftArm", (m.ax, m.hand + 1, 0)); m.add("offweapon", B(m.ax - .5, m.hand + .5, -2, 1, 1, 4, "dark"), B(m.ax - .3, m.hand - .2, -11, .6, 2.4, 9, "blade"))
    aura(m, 15, 6)
    return m


def orc():  # high orc warrior, great axe
    m = human(Model("orc", palette(VIOLET, bone=["4a466c", "8a88b0", "c8c8e4", "f4f4ff"])), leg=12, torso=15, chest=14, depth=8, hipx=3.6, arm=5.5, armlen=16, spread=8, lean=6)
    leg(m, 5.4, "flesh", "plate"); arm(m, 5.5, "flesh:crack", "plate", "flesh"); torso(m, "flesh", "flesh:crack", False); T = m.top
    m.add("body", B(-7.5, T - 9, -4.6, 15, 2, 9.2, "trim", (0, 0, 28)), B(-5, m.leg - 7, -4.8, 10, 8, .8, "cloth:rag"), B(-5, m.leg - 7, 4, 10, 8, .8, "cloth:rag"), B(-2, m.leg - 1.5, -5.2, 4, 3.5, 1.2, "bone"))
    m.both(B(-7.2, T - 6, -4.4, 6.6, 5, 1, "plate", (0, 0, 4)))
    m.add("head", B(-4, T - 1, -5.5, 8, 8, 8, "flesh", dec=eyes(.36, .50, .08, .38, 2, .10)), B(-4.4, T + 4.6, -6.4, 8.8, 1.4, 2, "plate"), B(-3.6, T - 2, -6.6, 7.2, 3.2, 3, "flesh"),
          B(-1.4, T + 6, -4, 2.8, 5, 9, "plume"), B(-1.2, T - 4, 2.6, 2.4, 11, 2, "plume:rag"))
    m.both(*spike(-2.8, T - .4, -6.9, 4.4, 1.2, (12, 0, -12), "bone", (-14, 0, 10)), B(-6.6, T + 1.5, -2, 3, 2.4, 1, "flesh", (0, 20, 16)), bone="head")
    pauldron(m, 8.5, 5, 9, "plate", 2, 2)
    great_axe(m, 30, 11); aura(m, 24, 9)
    return m


def great_axe(m, L=30, r=11, ang=-6, double=True):
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (ang, 0, 0)
    z = -L * .72
    m.add("weapon", B(x - .7, y - .7, z - 2, 1.4, 1.4, L, "dark"), B(x - 1.2, y - 2, z, 2.4, 4, 5, "trim"), B(x - .5, y - r, z - 2, 1, r - 1.5, 9, "blade"), B(x - .4, y - r - 1.5, z - 4, .8, 2.4, 13, "glow"),
          B(x - .5, y - .5, z - 6, 1, 1.2, 5, "blade"))
    if double: m.add("weapon", B(x - .5, y + 1.5, z - 1, 1, r * .6, 7, "blade"), B(x - .4, y + 1.5 + r * .6, z - 2.4, .8, 1.6, 9.8, "glow"))


def vindicator():  # Shadow Executioner: iron mask, hood, huge cleaver
    m = human(Model("vindicator", palette(CRIMSON, trim=["3a1530", "8a3058", "e87a9a"])), leg=14, torso=14, chest=11, depth=7, hipx=2.8, arm=4.4, armlen=14, spread=7)
    leg(m, 4.4, "cloth", "plate"); arm(m, 4.4, "flesh", "plate"); torso(m, "cloth", "armor"); T = m.top
    m.add("head", B(-3.8, T, -4, 7.6, 8, 7.6, "plate", dec=[("north", .08, .36, .92, .50, "dark", 0), *eyes(.38, .48, .14, .42, 2), *[("north", .30 + i * .16, .66, .36 + i * .16, .86, "dark", 0) for i in range(3)]]),
          B(-4.8, T + 5.6, -4.8, 9.6, 3.6, 9.8, "cloth"), B(-4.8, T - 1.5, 2, 9.6, 8, 3.2, "cloth"), B(-2.5, T + 7.6, 1, 5, 4, 5, "cloth", (-24, 0, 0)))
    m.both(B(-5, T - 1.5, -4, 1.4, 7.6, 6.6, "cloth"), bone="head")
    m.add("body", B(-3.6, m.leg - 9, -4.2, 7.2, 10, .6, "cloth:rag"), B(-6.2, m.leg - 9, 3.4, 12.4, 10, .6, "cloth:rag"), B(-6.2, T - 7, -4.2, 12.4, 1.4, 8.4, "trim", (0, 0, -30)))
    pauldron(m, 7.5, 4.5, 8, "plate", 3, 2)
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (14, 0, 0)
    m.add("weapon", B(x - .6, y - .6, -4, 1.2, 1.2, 12, "dark"), B(x - 1, y - 2.6, -5.4, 2, 5.4, 1.6, "trim"), B(x - .5, y - 5, -25, 1, 7, 20, "blade"), B(x - .4, y - 6.4, -26, .8, 1.6, 20, "glow"), B(x - .4, y - 3, -28, .8, 5, 3, "blade"))
    aura(m, 20, 9, (20, 20, 12, 5))
    return m


def enderman():  # Shadow Stalker: tall wraith with long claws
    m = human(Model("enderman", palette(TOXIC)), leg=20, torso=15, chest=9, depth=5, hipx=2, arm=3, armlen=24, spread=4, lean=6)
    leg(m, 2.8, "flesh", "dark", False); torso(m, "flesh", "dark", True); T = m.top
    x, h = -m.ax - 1.5, m.hand
    m.limbs("rightArm", "leftArm", B(x, h + 13, -1.5, 3, 11, 3, "flesh"), B(x - .3, h + 3, -1.8, 3.6, 11, 3.6, "dark:crack"),
            *[B(x + i * 1.2, h - 5, -1.6 + (i % 2) * .6, .7, 8.5, .9, "glow", (8, 0, 3 - i * 3)) for i in range(3)])
    m.add("head", B(-3.5, T, -4, 7, 8, 7, "dark", dec=[*eyes(.36, .50, .08, .42, 2.4, .12), ("north", .24, .72, .76, .76, "eye", 1)]), B(-3, T - 1.5, -4.4, 6, 2, 5, "flesh"), B(-4, T + 5.6, -4.6, 8, 3.4, 8.6, "cloth"), B(-4, T - 2, 1.6, 8, 8, 2.8, "cloth"))
    m.both(*chain(-3, T + 8, -1, (6, 1.8, 1.8, (-14, 0, -34), "bone"), (5.5, 1.3, 1.3, (-4, 0, -4), "bone"), (4.5, .8, .8, (10, 0, 18), "glow")), bone="head")
    m.both(B(-7.4, T - 3, -3, 5, 3, 6, "cloth", (0, 0, -16)), B(-2.2, T - 1, 2.4, 1.4, 7, 1.4, "bone", (-40, 0, -24)))
    m.add("body", B(-4.6, m.leg - 11, -3, 9.2, 12, 6, "cloth:rag", only=("north", "south", "east", "west")))
    cape(m, 11, 27); aura(m, 20, 12, (18, 24, 14, 5))
    return m


# ================================================================== beasts
def quad(m, y, front, back, lx):
    m.bone("body", "root", (0, y, 0))
    m.bone("aura", "root", (0, 0, 0))
    for i, (sx, z) in enumerate(((-1, front), (1, front), (-1, back), (1, back))):
        m.bone(f"leg{i}", "body", (sx * lx, y, z))


def wolf():  # steel-fanged lycan wolf
    m = Model("wolf", palette(BLUE), (3, 2.5, .8)); quad(m, 12, -6.5, 6.5, 3)
    m.add("body", B(-4, 9, -9, 8, 9, 9, "fur"), B(-3.2, 9.5, -1, 6.4, 7, 10, "fur"), B(-4.6, 14, -9.5, 9.2, 5.5, 8, "fur", (8, 0, 0)), B(-1, 17, -7, 2, 4.5, 14, "plume", (-6, 0, 0)))
    m.both(B(-5, 11, -8, 1.4, 7, 6, "plate", (0, 0, 6)))
    m.bone("head", "body", (0, 16, -9))
    m.add("head", B(-3.4, 13, -15, 6.8, 6.5, 7, "fur", dec=[("north", .06, .22, .36, .42, "eye", 1.8, .1), ("north", .64, .22, .94, .42, "eye", 1.8, .1), ("east", .70, .24, .92, .40, "eye", 1.4), ("west", .08, .24, .30, .40, "eye", 1.4)]),
          B(-1.9, 13.6, -20, 3.8, 3, 5.5, "fur", dec=[("north", .3, 0, .7, .4, "dark", 0)]), B(-3.2, 17.6, -15.4, 6.4, 2, 6, "plate"))
    m.both(B(-3.4, 18.5, -11.5, 2, 5.5, 1.4, "fur", (12, 0, -14)), B(-1.7, 11.8, -19.6, .8, 2.4, .8, "bone"), bone="head")
    m.bone("jaw", "head", (0, 13.4, -14.5), (-8, 0, 0)); m.add("jaw", B(-1.6, 11.9, -19.2, 3.2, 1.6, 5, "flesh")); m.both(B(-1.5, 13, -18.6, .7, 1.4, .7, "bone"), bone="jaw")
    for i, (sx, z) in enumerate(((-1, -6.5), (1, -6.5), (-1, 6.5), (1, 6.5))):
        x, back = sx * 3 - 1.5, i > 1
        m.add(f"leg{i}", B(x - .2, 6, z - 2, 3.4, 8, 4.4, "fur"), B(x + .3, 1, z - (.2 if back else 1.4), 2.4, 6, 2.6, "fur"), B(x, 0, z - 2.6, 3, 1.6, 4, "dark"), B(x + .2, 0, z - 3.8, 2.6, 1, 1.4, "glow"))
    m.bone("tail", "body", (0, 16, 9), (-28, 0, 0))
    m.add("tail", B(-1.2, 7, 8.4, 2.4, 9.5, 2.6, "fur"), B(-1.7, 1, 8, 3.4, 7.5, 3.4, "plume:rag"))
    aura(m, 20, 7)
    return m


def spider():  # armoured arachnid with blade legs
    m = Model("spider", palette(TOXIC), (4, 2.5, .8))
    m.bone("body", "root", (0, 9, 0)); m.bone("aura", "root", (0, 0, 0)); m.bone("head", "body", (0, 9, -5))
    m.add("body", B(-4.5, 6.5, -5, 9, 6, 9, "chitin"), B(-6.5, 7, 4, 13, 9, 13, "chitin", (-10, 0, 0), (0, 9, 4), dec=[("up", .42, .15, .58, .85, "eye", 3), ("up", .2, .42, .8, .56, "eye", 3)]), B(-5, 12, 6, 10, 5, 9, "plate", (-10, 0, 0), (0, 9, 4)), B(-1, 5.5, 16, 2, 2, 4, "glow"))
    m.both(*spike(-3.6, 16, 7, 7, 2, (-24, 0, -22)), *spike(-2.2, 17, 11, 7, 2, (-36, 0, -10)))
    m.add("head", B(-4, 6, -12, 8, 6, 7, "chitin", dec=[*eyes(.30, .52, .08, .30, 1.4), *eyes(.18, .30, .34, .46, 1), *eyes(.58, .70, .24, .36, 1)]), B(-3, 11, -11, 6, 2, 5, "plate"))
    m.both(B(-3, 1.5, -13.6, 1.6, 5.5, 2, "bone", (-14, 0, -6)), B(-2.7, .6, -13, 1, 2, 1, "glow", (0, 0, 8)), bone="head")
    for i in range(8):
        sx, k = (-1 if i % 2 == 0 else 1), i // 2
        z = -3.6 + k * 2.3; yaw = (-46, -16, 16, 46)[k]
        m.bone(f"leg{i}", "body", (sx * 4, 9, z), (0, yaw if sx < 0 else -yaw, 0))
        up, *tip = chain(-4, 9, z, (11, 2, 2.2, (0, 0, -52), "chitin"), (9, 1.6, 1.8, (0, 0, -158), "chitin"), (7.4, .9, 1, (0, 0, -168), "glow"))
        m.bone(f"leg{i}_tip", f"leg{i}", (-sx * tip[0].piv[0], tip[0].piv[1], z))
        m.add(f"leg{i}", up if sx < 0 else up.mirror()); m.add(f"leg{i}_tip", *(tip if sx < 0 else [q.mirror() for q in tip]))
    aura(m, 24, 6)
    return m


def creeper():  # walking bomb: cracked shell around a burning core
    m = Model("creeper", palette(["4a0f6a", "e048ff", "ffe0ff"]), (2.5, 3, 1.2))
    m.bone("body", "root", (0, 7, 0)); m.bone("head", "body", (0, 19, 0)); m.bone("aura", "root", (0, 0, 0))
    m.add("body", B(-4, 6, -2.5, 8, 13, 5, "flesh:crack"), B(-2.5, 9, -3.2, 5, 6, 6.4, "glow"), B(-4.8, 15, -3.4, 9.6, 4.5, 6.8, "plate"), B(-4.6, 5.5, -3.2, 9.2, 3.5, 6.4, "armor"))
    m.both(B(-5, 9, -3.6, 2.4, 6.5, 7.2, "plate", (0, 0, 4)), *spike(-4.4, 18, 0, 7, 2, (0, 0, -40), "blade"), *spike(-2.4, 18, 3, 7, 1.8, (-44, 0, -12), "blade"))
    m.add("head", B(-4, 19, -4, 8, 8, 8, "flesh:crack", dec=[("north", .10, .22, .38, .48, "eye", 2), ("north", .62, .22, .90, .48, "eye", 2), ("north", .38, .48, .62, .78, "eye", 1.6), ("north", .26, .62, .40, .92, "eye", 1.6), ("north", .60, .62, .74, .92, "eye", 1.6)]),
          B(-4.5, 25, -4.5, 9, 3, 9, "plate"), *spike(0, 27.5, -2, 7, 2, (8, 0, 0), "blade"))
    m.both(*spike(-3.4, 27.5, 0, 6, 1.7, (0, 0, -24), "blade"), bone="head")
    for i, (x, z) in enumerate(((-2.4, 4), (2.4, 4), (-2.4, -4), (2.4, -4))):
        m.bone(f"leg{i}", "root", (x, 7, z))
        m.add(f"leg{i}", B(x - 2.2, 0, z - 2.2, 4.4, 7, 4.4, "armor"), B(x - 2.4, 0, z - 3.2, 4.8, 2, 5.4, "plate"))
    aura(m, 18, 9)
    return m


# ================================================================== named commanders
def iron_golem():  # Iron: horned giant in full plate with tower shield and war hammer
    m = human(Model("iron_golem", palette(BLUE), (5, 4.5, 1.8)), leg=17, torso=19, chest=18, depth=11, hipx=4.6, arm=7, armlen=20, spread=7)
    leg(m, 7, "armor", "plate", True, True); arm(m, 7, "armor", "plate"); torso(m, "armor", "plate"); T = m.top
    m.both(B(-9.4, T - 11, -6.6, 8.6, 9.5, 2, "plate", (-6, 0, 5)), B(-6, m.leg - 7, -6.4, 5.6, 8, 1.4, "plate", (8, 0, 3)))
    m.add("body", B(-7, T - 2, -4.5, 14, 4, 9, "armor"), B(-1.6, T - 9.5, -7.4, 3.2, 5.6, 1.4, "glow", (0, 0, 0)))
    m.add("head", B(-4.6, T, -5, 9.2, 9.5, 9, "armor", dec=[("north", .08, .40, .92, .54, "dark", 0), *eyes(.42, .52, .14, .42, 2.2)]), B(-5.2, T + 6, -5.6, 10.4, 4.4, 10.2, "plate"), B(-1, T + 1, -6.4, 2, 9.6, 1.6, "trim"), B(-3.6, T - .6, -5.8, 7.2, 4, 1.6, "plate"))
    m.both(*chain(-4.8, T + 7.6, -.5, (5, 3, 3, (0, 0, -82), "bone"), (5, 2.4, 2.4, (4, 0, -32), "bone"), (5, 1.5, 1.5, (12, 0, 6), "bone")), bone="head")
    pauldron(m, 11.5, 7, 12.5, "plate", 3, 2)
    cape(m, 17, 28)
    x, y = m.ax, m.hand + 6
    m.bone("offweapon", "leftArm", (x, y, 0), (0, 0, 0))
    m.add("offweapon", B(x + 3.8, y - 14, -9, 1.8, 28, 18, "plate", dec=[("west", .46, .10, .54, .90, "eye", 3), ("west", .15, .42, .85, .48, "eye", 3)]), B(x + 3.6, y - 17.5, -6, 1.6, 4, 12, "trim"), B(x + 5.4, y - 3, -3, 1.6, 6, 6, "glow", (45, 0, 0)))
    wx, wy = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (16, 0, 0)
    m.add("weapon", B(wx - .9, wy - .9, -22, 1.8, 1.8, 34, "dark"), B(wx - 4, wy - 5.5, -29, 8, 11, 8, "plate:crack"), B(wx - 4.6, wy + 5, -29.6, 9.2, 1.8, 9.2, "trim"), B(wx - 4.6, wy - 6.8, -29.6, 9.2, 1.8, 9.2, "trim"))
    aura(m, 34, 13, (34, 26, 16, 8))
    return m


def ravager():  # Tank: armoured alpha ice bear
    m = Model("ravager", palette(BLUE, fur=["06060e", "15162e", "2f3464", "6470b8"]), (5, 4, 1.5)); quad(m, 17, -11, 11, 7)
    m.add("body", B(-9.5, 12, -16, 19, 18, 15, "fur"), B(-9, 12, -2, 18, 16, 19, "fur"), B(-7.5, 27, -13, 15, 6, 13, "fur", (-6, 0, 0)), B(-10.2, 20, -4, 20.4, 9, 14, "plate"), B(-2, 28, 2, 4, 5, 15, "plume", (-8, 0, 0)))
    m.both(B(-12, 17, -16, 5, 14, 12, "plate", (0, 0, -8)), *spike(-9, 30, -11, 11, 3, (0, 0, -34), "crystal"), *spike(-5.6, 31.5, -7, 12, 2.8, (-16, 0, -18), "crystal"), *spike(-6, 28, 2, 9, 2.6, (-26, 0, -18), "crystal"), *spike(-5.6, 27, 9, 7, 2.2, (-36, 0, -18), "crystal"))
    m.bone("head", "body", (0, 23, -16))
    m.add("head", B(-6, 17, -27, 12, 12, 12, "fur", dec=[("north", .08, .30, .32, .44, "eye", 2.6, .1), ("north", .68, .30, .92, .44, "eye", 2.6, .1), ("east", .76, .30, .94, .42, "eye", 2), ("west", .06, .30, .24, .42, "eye", 2)]),
          B(-3.6, 19, -33, 7.2, 5, 7, "fur", dec=[("north", .28, 0, .72, .38, "dark", 0)]), B(-6.6, 26, -27.8, 13.2, 4.4, 11, "plate"), B(-1.4, 23, -34, 2.8, 7, 2, "plate", (-38, 0, 0), (0, 24, -30)))
    m.both(B(-3.3, 16.2, -32.8, 1.3, 4, 1.3, "bone"), B(-7.6, 27.5, -20, 4, 4, 2, "fur", (0, 0, 14)), *spike(-5.4, 29.5, -23, 8, 2.2, (14, 0, -34), "crystal"), bone="head")
    m.bone("jaw", "head", (0, 18.6, -26), (-8, 0, 0)); m.add("jaw", B(-3.2, 16.2, -32.2, 6.4, 2.6, 7, "flesh")); m.both(B(-3, 18.4, -31.4, 1, 2.4, 1, "bone"), bone="jaw")
    for i, (sx, z) in enumerate(((-1, -11), (1, -11), (-1, 11), (1, 11))):
        x = sx * 7 - 4
        m.add(f"leg{i}", B(x, 7, z - 4, 8, 13, 9, "fur"), B(x + .3, 1, z - 3.6, 7.4, 8, 7.6, "fur"), B(x - .4, 4, z - 4.6, 8.8, 5, 5, "plate"), B(x - .3, 0, z - 6, 8.6, 3, 10, "dark"), *[B(x + .5 + k * 2.8, 0, z - 8.4, 1.6, 1.8, 3, "glow") for k in range(3)])
    m.add("body", B(-2, 20, 16.4, 4, 5, 4, "fur", (-20, 0, 0)))
    aura(m, 44, 13)
    return m


def wither_skeleton():  # Igris: blood-red plume and cape, black knight's plate, great sword
    m = human(Model("wither_skeleton", palette(CRIMSON, plate=["0a0810", "1e1a30", "3a3458", "665c8e"], cloth=["12030c", "3a0a1e", "701430", "a82448"], trim=["4a1024", "a82a48", "ff8098"], plume=["2a0414", "8c1030", "e02848", "ff9098"], rim=["3a2c50", "7a64a0", "cdb8f0"]), (3.5, 4, 1.6)), leg=17, torso=15, chest=11, depth=7, hipx=2.9, arm=4.4, armlen=15.5, spread=6)
    leg(m, 4.4, "armor", "plate", True, True); arm(m, 4.4); torso(m); T = m.top
    m.both(B(-5.7, T - 8, -4.3, 5.4, 6.5, 1.2, "plate", (-6, 0, 6)), B(-4.6, m.leg - 6.5, -4.2, 4.2, 7.5, 1, "plate", (8, 0, 4)))
    m.add("body", B(-5, T - 1, -4, 10, 2.6, 7.6, "armor"), B(-6.4, m.leg - 8, 3.2, 12.8, 9, .6, "cloth:rag"))
    m.add("head", B(-3.8, T + .6, -4, 7.6, 8, 7.6, "armor", dec=[("north", .08, .38, .92, .52, "dark", 0), *eyes(.40, .50, .12, .43, 2.2, -.05)]), B(-4.3, T + 5.4, -4.6, 8.6, 3.8, 8.6, "plate"),
          B(-.8, T + 1, -5.6, 1.6, 9, 1.6, "plate", (6, 0, 0)), B(-2.8, T, -4.8, 5.6, 3.4, 1.2, "plate"), B(-1, T + 9, -4, 2, 3.4, 8.4, "trim"))
    m.both(B(-5.2, T + 3, -3.4, 1.4, 5, 6, "plate", (0, 0, -6)), B(-6, T + 6, -1.6, 1.4, 5.5, 2.4, "blade", (-26, 0, -16)), bone="head")
    m.bone("plume", "head", (0, T + 11, 2), (0, 0, 0))
    m.add("plume", B(-1.3, T + 10, -2.5, 2.6, 5.5, 7, "plume"), B(-1.6, T + 7, 4, 3.2, 8, 4, "plume", (14, 0, 0)), B(-1.8, T - 7, 6.6, 3.6, 15, 2.2, "plume:rag", (12, 0, 0)), B(-.8, T - 9, 7.6, 1.6, 15, 2.4, "plume:rag", (20, 0, 0)))
    pauldron(m, 8, 5, 8.6, "plate", 3, 2)
    m.limbs("rightArm", "leftArm", B(-m.ax - 3.8, m.hand + 6, -1.2, 1.4, 6, 2.4, "blade", (0, 0, -14)))
    cape(m, 15, 29)
    x, y = -m.ax, m.hand + 1
    m.bones["weapon"].rot = (22, 0, 0)
    m.add("weapon", B(x - .6, y - .6, -3, 1.2, 1.2, 9, "dark"), B(x - 1, y - 1, 5.6, 2, 2, 2, "glow"), B(x - 1.1, y - 5, -4.6, 2.2, 10, 1.8, "trim"), B(x - .5, y - 2, -32, 1, 4, 28, "blade"), B(x - .4, y - 1.2, -35.5, .8, 2.4, 3.6, "glow"))
    aura(m, 26, 11, (26, 28, 14, 6))
    return m


def warden():  # Beru: the ant king
    m = human(Model("warden", palette(VIOLET, chitin=["07060f", "191434", "382c74", "7a68cc"], plate=["0c0a1a", "241c4c", "4a3c8c", "8a7cd8"]), (4.5, 4.5, 1.8)), leg=18, torso=15, chest=11, depth=7, hipx=3, arm=4, armlen=18, spread=9, lean=6)
    T, L = m.top, m.leg
    m.limbs("rightLeg", "leftLeg", B(-5.2, 9, -2.4, 4.6, 10, 5, "chitin"), B(-4.8, 1.5, -1.2, 3.6, 9, 3.6, "chitin"), B(-5.6, 7.5, -3.6, 5, 4.5, 2.4, "plate", (-10, 0, 0)), B(-5.2, 0, -4.6, 4.4, 2, 7, "dark"), B(-5, 0, -6.6, 1.3, 1.4, 2.6, "glow"), B(-2.5, 0, -6.6, 1.3, 1.4, 2.6, "glow"), B(-4, 8, 2, 2, 6, 1.6, "blade", (-34, 0, 0)))
    m.add("body", B(-3.6, L, -2.6, 7.2, 7, 5.4, "flesh"), B(-6, T - 9, -4, 12, 9.4, 8, "chitin", dec=[("north", .44, .2, .56, .7, "eye", 2.6)]), B(-4.6, L - 1.5, -3.2, 9.2, 3, 6.6, "plate"), B(-4, T - 1, -3, 8, 2.6, 6, "chitin"),
          B(-3.6, L - 8, 3, 7.2, 9, 6, "chitin", (34, 0, 0), (0, L, 3)), B(-2.4, L - 14, 4.4, 4.8, 7, 4, "chitin", (48, 0, 0), (0, L, 3)))
    m.both(B(-6.4, T - 8, -5, 5.6, 6.4, 1.8, "plate", (-6, 0, 8)))
    ax, h = -m.ax, m.hand
    m.limbs("rightArm", "leftArm", B(ax - 2, h + 9.5, -2, 4, 8.5, 4, "chitin"), B(ax - 2.4, h + 1.5, -2.4, 4.8, 9, 4.8, "plate"), B(ax - 1.8, h - .5, -1.8, 3.6, 2.6, 3.6, "dark"),
            *[B(ax - 1.8 + i * 1.3, h - 6, -1.8 + (i % 2), 1, 6.5, 1.2, "glow", (10, 0, 4 - i * 4)) for i in range(3)], B(ax - 4.4, h + 3, -.6, 2.4, 9, 1.4, "blade", (0, 0, -16)))
    pauldron(m, 7.5, 5, 8, "chitin", 2, 2)
    m.add("head", B(-4, T + 1, -5, 8, 8, 8.4, "chitin", dec=eyes(.34, .56, .04, .40, 2.6, .14)), B(-4.4, T + 6.6, -5.6, 8.8, 3.4, 9.4, "plate"), B(-2, T + .4, -6.4, 4, 3, 2, "plate"), B(-3, T + 8, 1.5, 6, 5, 5, "chitin", (-34, 0, 0)), B(-1.6, T + 11, 6, 3.2, 4, 5, "chitin", (-30, 0, 0)))
    m.both(*chain(-3, T + 1.6, -4.6, (4.6, 2, 1.8, (112, 0, -24), "plate"), (4, 1.4, 1.2, (128, 0, 28), "bone")),
           *chain(-2.4, T + 9.4, -4, (7, 1.1, 1.1, (8, 0, -26), "chitin"), (7, .8, .8, (-34, 0, -34), "glow")), *spike(-4, T + 8, 1, 8, 2.2, (-46, 0, -20)), bone="head")
    m.pair("rightWing", "leftWing", "body", (-2, T - 3, 4.2), (0, 18, 0))
    m.limbs("rightWing", "leftWing", B(-31, T - 8, 4.4, 30, 11, 0, "wing", (0, 0, 32), (-2, T - 3, 4.4), only=("south",)), B(-25, T - 12, 4.9, 23, 8, 0, "wing", (0, 0, -8), (-2, T - 7, 4.9), only=("south",)))
    del m.bones["cape"]
    aura(m, 26, 12)
    return m


def _finished(f):
    g = lambda: finish(f(), f.__name__)
    g.__name__ = f.__name__
    return g


ALL = [zombie, husk, drowned, skeleton, stray, ice_elf, goblin, orc, vindicator, enderman, wolf, spider, creeper, iron_golem, ravager, wither_skeleton, warden]
ALL = [_finished(f) for f in ALL]
globals().update({f.__name__: f for f in ALL})
