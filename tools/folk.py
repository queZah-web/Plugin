"""Those who stayed and set up shop, and the crabs they ride."""
from crew import body
from kit import Model


def face(m, eyes="tar"):
    for x in (-3, 1.4):
        m.box((x, 27.4, -4.2), (1.6, 1.2, 1), eyes, bone="head")
    m.box((-1, 25.4, -5), (2, 2.4, 1), "pale", bone="head")


def merchant():
    m = body("trader_0", 401, "cloth:grime", "bark:grime", "pale")
    face(m)
    m.box((-7, 30.6, -7), (14, 1, 14), "rope:coil", bone="head")
    m.box((-3.6, 31, -3.6), (7.2, 3.4, 7.2), "rope:band", bone="head")
    m.box((-4.2, 8, -2.6), (8.4, 11, 1), "signal:grime", bone="chest")
    m.box((-4.2, 15, -2.4), (8.4, 1.2, 4.8), "bark", bone="chest")
    return m


def smith():
    m = body("trader_1", 402, "rust:grime", "tar:grime", "pale")
    face(m)
    m.box((-4.4, 29, -4.4), (8.8, 3.8, 8.8), "bark:grime", bone="head")
    for x in (-3.6, .6):
        m.box((x, 29.6, -5.2), (3, 2.6, 1.4), "brass", faces={"north": "verdi"}, bone="head")
    m.box((-4.3, 7, -2.7), (8.6, 14, 1), "tar:plate", bone="chest")
    m.box((-1, 13, -3.6), (5, 3, 1.4), "bark", bone="chest")
    m.box((0, 15, -3.4), (1, 3, 1), "steel", bone="chest")
    m.box((2, 15, -3.4), (1, 2.4, 1), "brass", bone="chest")
    return m


def shade():
    m = body("trader_2", 403, "tar:grime", "tar:grime", "pale:grime")
    face(m, "signal")
    m.box((-4.7, 23.4, -4), (9.4, 9.2, 9), "verdi:grime", bone="head")
    m.box((-4.7, 30.6, -5.6), (9.4, 2, 2), "verdi:grime", bone="head")
    m.box((-4.3, 24, -4.5), (8.6, 2.8, 1), "cloth:band", bone="head")
    m.box((-5, 6, -2.8), (10, 17, 5.8), "verdi:grime", bone="chest", faces={"north": "tar:grime"})
    m.box((-1, 20, -3.4), (2, 2, 1), "brass", bone="chest")
    return m


def keeper():
    m = body("trader_3", 404, "signal:grime", "verdi:grime", "pale")
    face(m)
    m.box((-4.3, 30, -4.3), (8.6, 2.8, 8.6), "verdi:band", bone="head")
    m.box((-4.4, 22, -5), (8.8, 5, 2), "cloth:rock", bone="head")
    for x in (-3.6, 2.4):
        m.box((x, 12, -2.5), (1.2, 11, 5), "bark", bone="chest")
    m.box((-3, 13.4, -4), (6, 4, 1.8), "rope:coil", bone="chest")
    m.box((3.6, 6, -1), (3, 7, 3), "brass:plate", bone="leftLeg")
    return m


def stall():
    m = Model("stall", 97, 128)
    m.box((-7.5, 0, -5), (15, 8, 11), "wood:plank")
    m.box((-8, 8, -7), (16, 1.5, 14), "pale:plank")
    for x in (-7.5, 6):
        m.box((x, 9, 4.5), (1.5, 6, 1.5), "bark")
    for i in range(4):
        m.box((-8 + i * 4, 14.6, -7), (4, 1.2, 14), "cloth" if i % 2 else "verdi", rot=[-7, 0, 0], pivot=[0, 15, 6])
    m.box((-5, 9.5, -4), (4, 3, 4), "brass:plate")
    m.box((1, 9.5, -5), (5, 2, 5), "rope:coil")
    return m


def shorecrab():
    m = Model("shorecrab", 405, 256)
    m.bone("shell", [0, 12, 0])
    m.box((-14, 9, -10), (28, 7, 21), "signal:rock", bone="shell")
    m.box((-11, 15.6, -8), (22, 5, 17), "signal:rock", bone="shell")
    m.box((-13, 7.4, -9), (26, 2, 19), "pale:rock", bone="shell")
    for x, z in ((-12, -5), (9, -3), (-9, 5), (7, 4)):
        m.box((x, 17 if abs(x) < 10 else 15, z), (3, 3, 3), "brine:rock", bone="shell")
    m.box((-5, 20, -4), (10, 2, 10), "bark:grime", bone="shell")
    m.box((-5, 22, 4), (10, 4, 2), "bark:grime", bone="shell")
    m.box((-11.4, 12, -1), (22.8, 9, 3), "rope:band", bone="shell")
    for x in (-5, 3):
        m.box((x, 15, -11.5), (2, 6, 2), "bloom", bone="shell")
        m.box((x - .5, 20, -12), (3, 3, 3), "tar", bone="shell")
    for s, side in ((-1, "r"), (1, "l")):
        for i in range(3):
            b, z = f"leg_{side}{i}", -5 + i * 6
            m.bone(b, [s * 13, 11, z + 1.5])
            m.box((13 if s > 0 else -21, 9.5, z), (8, 3, 3), "bloom:rock", bone=b)
            m.box((19 if s > 0 else -21.5, 0, z + .3), (2.5, 11, 2.4), "bloom:rock", bone=b)
        b = f"claw_{side}"
        m.bone(b, [s * 11, 11, -9])
        m.box((8 if s > 0 else -13, 9, -16), (5, 4, 8), "bloom:rock", bone=b)
        m.box((6 if s > 0 else -13, 8, -24), (7, 7, 9), "signal:rock", bone=b)
        m.box((6 if s > 0 else -8, 9, -30), (2, 4, 7), "bloom", bone=b)
        m.box((11 if s > 0 else -13, 9, -29), (2, 4, 6), "bloom", bone=b)
    return m


TRADERS = [merchant(), smith(), shade(), keeper()]
CRAB = shorecrab()
STALL = stall()
