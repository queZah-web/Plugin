from kit import Model


def rocks(name, seed, mat, vein=None):
    """Four wear stages: every chip knocks a slab off."""
    slabs = [
        ((-7, 0, -6), (9, 5, 11), [0, 8, 0]), ((0, 0, -4), (7, 7, 9), [0, -14, 0]),
        ((-5, 4, -4), (8, 6, 7), [0, 20, 6]), ((-2, 8, -3), (5, 6, 5), [8, -10, -8]),
    ]
    out = []
    for stage in range(4):
        m = Model(f"{name}_{stage}", seed)
        for o, s, r in slabs[:4 - stage]:
            m.box(o, s, mat + ":rock", rot=r)
        if vein:
            bits = [((-7.5, 1, -4), (3, 3, 4)), ((5, 2, -2), (3, 3, 3)), ((-3, 7, -5), (4, 2, 3)), ((-1, 12, -2), (3, 3, 3))]
            for i, (o, s) in enumerate(bits[:4 - stage]):
                m.box(o, s, vein, rot=[0, i * 23, i * 9])
        for i in range(stage + 1):
            m.box((-7 + i * 4.3, 0, 6 - i % 2 * 2), (2, 1, 2), mat + ":rock", rot=[0, 31 * i, 0])
        out.append(m)
    return out


def crystals():
    spikes = [((-2, 0, -2), (4, 13, 4), [6, 20, -5]), ((2, 0, -1), (3, 9, 3), [4, 10, -22]),
              ((-6, 0, 0), (3, 8, 3), [-8, 30, 20]), ((-1, 0, 3), (3, 6, 3), [24, 0, 4])]
    out = []
    for stage in range(4):
        m = Model(f"node_brine_{stage}", 41)
        m.box((-6, 0, -5), (12, 2, 11), "pale:rock", rot=[0, 12, 0])
        for o, s, r in spikes[stage:]:
            m.box(o, s, "brine:rock", rot=r)
        m.box((4, 0, 3), (3, 3, 3), "brine:rock", rot=[0, 40, 0])
        out.append(m)
    return out


def driftwood():
    logs = [((-8, 0, -5), (15, 4, 4), [0, 7, 0]), ((-6, 0, 1), (14, 4, 4), [0, -9, 0]),
            ((-7, 4, -3), (13, 4, 4), [0, 18, 3]), ((-4, 7, -1), (11, 3, 3), [0, -24, -7])]
    out = []
    for stage in range(4):
        m = Model(f"node_timber_{stage}", 23)
        for i, (o, s, r) in enumerate(logs[:4 - stage]):
            m.box(o, s, ("pale" if i % 2 else "bark") + ":plank", rot=r, faces={"east": "rope", "west": "rope"})
        m.box((3, 0, 6), (4, 1, 1), "bark", rot=[0, 35, 0])
        out.append(m)
    return out


def drum(name, seed, body, lid, mark):
    m = Model(name, seed)

    def ring(y, h, r, mat, cap=None):
        d = r * .8284  # eight flat sides
        lift = 0
        for turned in (False, True):
            for ry in (0, 45):
                w, l = (d, 2 * r) if turned else (2 * r, d)
                lift += .04  # keeps the overlapping lids from flickering
                m.box((-w / 2, y, -l / 2), (w, h + lift, l), mat, rot=[0, ry, 0] if ry else None, faces={"up": cap or mat, "down": cap or mat})
    ring(1, 13, 5.5, body + ":drip", lid)
    for y in (0, 5, 9.5, 13.5):
        ring(y, 1, 6, "rust" if y in (0, 5) else body)
    m.box((-2, 6, -5.8), (4, 3, 1), mark, rot=[0, 0, 0], faces={"up": None, "down": None})
    m.box((1, 14.5, 1), (2, 1, 2), "iron")
    m.box((-3, 14.5, -2), (1, 1, 1), "brass")
    return m


def locker():
    m = Model("locker", 77)
    m.box((-7, 1, -5), (14, 8, 10), "verdi:drip")
    m.box((-7.5, 9, -5.5), (15, 3, 11), "verdi:plate")
    m.box((-6, 12, -4), (12, 1, 8), "verdi:plate")
    for x in (-7.5, 5.5):
        m.box((x, 0, -5.5), (2, 9, 11), "iron:grime")
    m.box((-1.5, 6.5, -6.3), (3, 4, 1), "brass")
    m.box((-4.5, 3, -5.3), (3, 2, 1), "signal", faces={"up": None, "down": None})
    for x in (-8.3, 7.3):
        m.box((x, 5, -2), (1, 2, 4), "rope:coil")
    return m


def strongbox():
    m = Model("strongbox", 78)
    m.box((-7, 0, -6), (14, 10, 12), "iron:grime")
    m.box((-7.5, 10, -6.5), (15, 3, 13), "iron:drip")
    for x in (-6, 3.5):
        m.box((x, 0, -6.6), (2.5, 13.4, 13.2), "brass:plate")
    m.box((-2, 5, -7.2), (4, 5, 1.5), "brass", faces={"north": "signal"})
    m.box((-.5, 6.5, -7.6), (1, 2, 1), "tar")
    return m


def bench(tier):
    m = Model(f"bench_{tier}", 100 + tier, 128)
    top = {1: "wood:plank", 2: "wood:plank", 3: "steel:plate"}[tier]
    leg = {1: "bark:plank:v", 2: "iron:grime", 3: "verdi:drip"}[tier]
    for x in (-8, 5):
        for z in (-7, 4):
            m.box((x, 0, z), (3, 10, 3), leg)
    m.box((-8, 10, -8), (16, 2, 16), top)
    m.box((-7, 3, -6), (14, 1, 12), "pale:plank" if tier < 3 else "iron:plate")
    if tier == 1:
        m.box((-6, 4, -3), (5, 4, 6), "rope:coil")
        m.box((2, 12, -4), (2, 1, 8), "wood", rot=[0, 24, 0])
        m.box((.5, 12, -5), (5, 3, 3), "iron:grime", rot=[0, 24, 0])
        m.box((-6, 12, 2), (6, 1, 4), "cloth", rot=[0, -11, 0])
        m.box((-6, 12, -5), (3, 2, 3), "shale:rock", rot=[0, 18, 0])
    if tier >= 2:
        m.box((-8, 12, 7), (16, 9, 1), "wood:plank" if tier == 2 else "steel:plate")
        for i, h in enumerate((5, 4, 6, 3)):
            m.box((-6 + i * 3.5, 19 - h, 6), (1, h, 1), ("iron", "brass", "steel", "rust")[i])
        m.box((3, 12, -6), (4, 2, 5), "iron:grime")
        m.box((3, 14, -6), (4, 3, 2), "signal:grime")
        m.box((3, 14, -2), (4, 3, 1), "iron:grime")
        m.box((4.5, 15, -8), (1, 1, 2), "brass")
        m.box((-5, 4, -4), (7, 4, 6), "verdi:drip" if tier == 2 else "signal:grime")
    if tier == 2:
        m.box((-6, 12, -3), (7, 1, 5), "cloth", rot=[0, 9, 0])
        m.box((-5, 13, -2), (4, 1, 1), "brass", rot=[0, 33, 0])
    if tier == 3:
        m.box((-7, 12, -1), (7, 7, 6), "verdi:plate", faces={"north": "tar:grime"})
        m.box((-6, 14, -1.4), (5, 3, 1), "signal", faces={"up": None, "down": None})
        m.box((-5, 19, 1), (3, 5, 3), "rust:band")
        m.box((-6, 12, -6), (6, 2, 3), "steel:plate", rot=[0, 7, 0])
        m.box((-8, 9, -8.3), (16, 1, 1), "signal:stripe")
    return m


def breaker():
    m = Model("breaker", 200, 128)
    m.bone("drum", [0, 11, 0])
    m.bone("shaker", [0, 18, 0])
    m.box((-10, 0, -8), (20, 3, 16), "iron:grime")
    for x in (-10, 7):
        m.box((x, 3, -6), (3, 13, 12), "verdi:drip")
    m.box((-7, 3, 3), (14, 9, 4), "verdi:drip")
    m.box((-7, 3, -8), (14, 3, 6), "rust:plate", rot=[-14, 0, 0])
    m.box((-10, 15, -6.5), (20, 1, 13), "signal:stripe")
    m.box((-6, 8, -3), (12, 6, 6), "steel:band", bone="drum")
    m.box((-6, 8, -3), (12, 6, 6), "steel:band", rot=[45, 0, 0], bone="drum")
    for x in (-5, -1, 3):
        m.box((x, 7, -.5), (2, 8, 1), "iron", rot=[20 * x, 0, 0], bone="drum", pivot=[0, 11, 0])
    m.box((-8, 16, -6), (16, 5, 1), "iron:drip", bone="shaker", rot=[-12, 0, 0])
    m.box((-8, 16, 5), (16, 5, 1), "iron:drip", bone="shaker", rot=[12, 0, 0])
    for x in (-8, 7):
        m.box((x, 16, -5), (1, 5, 10), "iron:drip", bone="shaker")
    m.box((10, 5, -4), (3, 6, 7), "tar:grime")
    m.box((11, 11, 0), (1, 9, 1), "rust:band")
    m.box((10, 8, -5), (2, 2, 1), "signal")
    return m


def step():
    m = Model("hull_step", 61)
    m.box((-8, 0, -8), (16, 8, 16), "wood:plank")
    m.box((-8, 8, 0), (16, 8, 8), "wood:plank", faces={"north": "pale:plank"})
    m.box((-8.2, 0, -8.2), (2, 8.2, 16.4), "rope:coil")
    m.box((6.2, 0, -8.2), (2, 8.2, 16.4), "rope:coil")
    return m


def door(kind, upper, open_):
    """Closed doors sit in the middle of the wall; open ones swing flat against the left side."""
    m = Model(f"door_{kind}_{'top' if upper else 'low'}{'_open' if open_ else ''}", 70 + upper)
    body, band = {"timber": ("wood:plank:v", "iron:grime"), "bulkhead": ("iron:drip", "verdi:plate")}[kind]

    def slab(o, s, mat):  # drawn as if closed, thickness on z
        if open_:
            o, s = (-8 + (o[2] + 2), o[1], -o[0] - s[0]), (s[2], s[1], s[0])
        m.box(o, s, mat)
    slab((-8, 0, -1.5), (16, 16, 3), body)
    for y in ((3, 11) if kind == "timber" else (0, 13) if upper else (1, 12)):
        slab((-8, y, -2), (16, 3, 4), band)
    if not upper:
        slab((4, 13 if kind == "timber" else 7, -3), (2, 2, 6), "brass")
    elif kind == "bulkhead":
        slab((-3, 4, -2), (6, 6, 4), "brass:plate")
        slab((-2, 5, -2.2), (4, 4, 4.4), "tar:grime")
    return m


def mooring():
    m = Model("mooring_post", 90)
    m.box((-7, 0, -7), (14, 3, 14), "shale:rock")
    m.box((-3, 3, -3), (6, 14, 6), "bark:plank:v")
    m.box((-4, 5, -4), (8, 4, 8), "rope:coil")
    m.box((-4, 15, -4), (8, 2, 8), "iron:plate")
    m.box((-7, 12, -1.5), (14, 2, 3), "iron:grime")
    m.box((-1.5, 17, -1.5), (3, 3, 3), "signal")
    m.box((-2, 20, -2), (4, 1, 4), "brass")
    m.box((4, 3, 2), (4, 1, 4), "rope:coil", rot=[0, 20, 0])
    return m


def ring(m, y, h, r, mat, bone="root"):
    """Eight flat sides out of four boxes, with the lids kept a hair apart."""
    d, lift = r * .8284, 0
    for w, l in ((2 * r, d), (d, 2 * r)):
        for ry in (0, 45):
            lift += .04
            m.box((-w / 2, y - lift / 2, -l / 2), (w, h + lift, l), mat, rot=[0, ry, 0] if ry else None, bone=bone)


def limpet():
    """Looks the same from both sides, so it sits right on any face."""
    m = Model("limpet", 95)
    m.bone("turn", [0, 5, 0])
    m.bone("tilt", [0, 5, 0], "turn")
    ring(m, 2.5, 5, 4.6, "signal:grime", "tilt")
    ring(m, 4, 2, 5.4, "iron:grime", "tilt")
    for x in (-3.6, 1.6):
        for z in (-3.6, 1.6):
            m.box((x, 1.5, z), (2, 7, 2), "tar", bone="tilt")
    m.box((-1.5, 1, -1.5), (3, 8, 3), "brass:plate", bone="tilt")
    return m


def depth_charge():
    m = Model("depth_charge", 96)
    ring(m, 1, 14, 5, "tar:grime")
    ring(m, 6, 3, 5.4, "signal")
    for y in (0, 14):
        ring(m, y, 2, 6, "iron:grime")
    m.box((-2, 16, -2), (4, 2, 4), "brass:plate")
    m.box((-1, 18, -1), (2, 1, 2), "signal")
    m.box((-7.2, 10, -1), (2, 3, 2), "rope:coil")
    m.box((5.2, 10, -1), (2, 3, 2), "rope:coil")
    return m


def tar_pot():
    m = Model("tar_pot", 97)
    m.box((-3, 0, -3), (6, 5, 6), "rust:grime")
    m.box((-2, 5, -2), (4, 2, 4), "rust:grime", faces={"up": "tar"})
    m.box((-2.5, 6.5, -2.5), (5, 1, 5), "rope:coil", faces={"up": "tar"})
    m.box((-.5, 7, -.5), (1, 3, 1), "signal", rot=[0, 0, 14])
    return m


CHARGES = [limpet(), depth_charge(), tar_pot()]
NODES = {
    "node_shale": rocks("node_shale", 11, "shale"),
    "node_bloom": rocks("node_bloom", 12, "shale", "bloom:rock"),
    "node_brine": crystals(),
    "node_timber": driftwood(),
}
SINGLE = {
    "drum": drum("drum", 31, "verdi", "verdi:plate", "brine"),
    "drum_tar": drum("drum_tar", 32, "tar", "tar:grime", "signal:stripe"),
    "locker": locker(), "strongbox": strongbox(), "bench_1": bench(1), "bench_2": bench(2), "bench_3": bench(3),
}
SINGLE["hull_step"] = step()
SINGLE["mooring_post"] = mooring()
DOORS = [door(k, u, o) for k in ("timber", "bulkhead") for u in (False, True) for o in (False, True)]
BREAKER = breaker()
