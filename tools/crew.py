"""The brined crew: people the salt never let go of. Limbs are bones so they can walk and swing."""
from kit import Model


def body(name, seed, coat, legs, skin="cloth:grime"):
    m = Model(name, seed, 128)
    for b, p in (("head", [0, 24, 0]), ("chest", [0, 24, 0]), ("rightArm", [-5, 22, 0]), ("leftArm", [5, 22, 0]), ("rightLeg", [-2, 12, 0]), ("leftLeg", [2, 12, 0])):
        m.bone(b, p)
    m.box((-4, 24, -4), (8, 8, 8), skin, bone="head")
    m.box((-4, 12, -2), (8, 12, 4), coat, bone="chest")
    for s, side in ((-1, "right"), (1, "left")):
        x = -8 if s < 0 else 4
        m.box((x, 12, -2), (4, 12, 4), skin, bone=side + "Arm")
        m.box((x - .3, 16, -2.3), (4.6, 8.3, 4.6), coat, bone=side + "Arm")
        x = -4 if s < 0 else 0
        m.box((x, 0, -2), (4, 12, 4), legs, bone=side + "Leg")
        m.box((x - .2, 0, -2.6), (4.4, 4, 4.9), "tar", bone=side + "Leg")
    return m


def salt(m, bone, *spots):
    for x, y, z, w, h, d in spots:
        m.box((x, y, z), (w, h, d), "brine:rock", bone=bone)


def deckhand():
    m = body("deckhand", 301, "tar:grime", "bark:grime")
    m.box((-5, 29.5, -5), (10, 1, 11), "signal:grime", bone="head")
    m.box((-4.3, 30, -4.3), (8.6, 3, 8.6), "signal:grime", bone="head")
    for x in (-3, 1):
        m.box((x, 27.2, -4.2), (2, 1.2, 1), "tar", bone="head")
    salt(m, "head", (-3, 22.6, -5, 6, 3.6, 2), (3, 25, -2, 2, 3, 3))
    salt(m, "chest", (-4.6, 20, -1, 2, 3, 3), (1, 13, -2.8, 3, 4, 1))
    salt(m, "leftArm", (6, 21.5, -2.8, 3, 3, 4))
    m.box((-4.2, 14, -2.4), (8.4, 1.5, 4.8), "rope:coil", bone="chest")
    m.box((-6.7, 2, -.7), (1.4, 12, 1.4), "wood", bone="rightArm")
    m.box((-6.5, 1, -4), (1, 1, 4.4), "iron", bone="rightArm")
    m.box((-6.5, 1.8, -4), (1, 3, 1), "steel", bone="rightArm")
    return m


def gunner():
    m = body("gunner", 302, "verdi:grime", "cloth:grime", "pale:grime")
    m.box((-4.4, 28.8, -4.4), (8.8, 3.6, 8.8), "cloth:band", bone="head")
    m.box((-4.4, 23.8, -4.4), (8.8, 2.8, 8.8), "cloth:band", bone="head")
    for x in (-3.6, .6):
        m.box((x, 26.2, -5.2), (3, 2.8, 1.4), "brass", faces={"north": "tar"}, bone="head")
    m.box((-4.3, 27, -4.3), (8.6, 1, 8.6), "bark", bone="head")
    salt(m, "head", (-5, 30, 0, 3, 3, 3))
    salt(m, "chest", (-3, 21, 1.6, 6, 3, 1.6))
    salt(m, "rightArm", (-9, 20, -2, 2, 4, 3))
    for i in range(3):
        m.box((-3.4 + i * 2.6, 15, -3), (1.8, 3, 1.2), "brass:plate", bone="chest")
    m.box((-4.2, 13.4, -2.4), (8.4, 1.4, 4.8), "bark", bone="chest")
    # built along the forearm, so it points ahead once the arm comes up
    m.box((-6.8, 0, -.8), (1.6, 14, 1.6), "iron:plate", bone="rightArm")
    m.box((-7.2, 7, -1.2), (2.4, 5, 2.4), "wood", bone="rightArm")
    m.box((-6.6, 8, -3.6), (1.2, 2.4, 2.6), "brass", bone="rightArm")
    m.box((-6.5, -1.5, -.5), (1, 2, 1), "rust", bone="rightArm")
    return m


def bosun():
    m = body("bosun", 303, "signal:grime", "tar:grime", "shale:grime")
    m.box((-5, 12.5, -3.2), (10, 9.5, 6.4), "iron:drip", bone="chest")
    m.box((-1.5, 15, -3.8), (3, 3, 1), "brass:plate", bone="chest")
    for x in (-4.5, 3.5):
        m.box((x, 18, -3.6), (1, 6.4, 7.2), "bark", bone="chest")
    m.box((-4.4, 30, -4.4), (8.8, 2.6, 8.8), "tar:grime", bone="head")
    m.box((-4.6, 29.6, -5.8), (9.2, .8, 3), "tar", bone="head")
    m.box((-1, 30.4, -4.9), (2, 2, 1), "brass", bone="head")
    for x in (-3, 1.4):
        m.box((x, 27, -4.3), (1.6, 1.2, 1), "signal", bone="head")
    salt(m, "head", (-4, 22, -5, 8, 4.4, 3), (-2, 20, -4.6, 4, 2.4, 2))
    salt(m, "leftArm", (4, 21, -3.2, 5.6, 4.4, 6.2), (6.6, 24.6, -1.4, 2.6, 2.6, 2.8))
    salt(m, "rightArm", (-9.4, 21.4, -3, 5, 3.6, 6))
    # a grapnel anchor for a club
    m.box((-6.8, -3, -.8), (1.6, 17, 1.6), "iron", bone="rightArm")
    m.box((-7.2, -4.6, -6), (2.4, 2.4, 12), "iron:grime", bone="rightArm")
    for z in (-6.6, 4.8):
        m.box((-7, -3.4, z), (2, 4.6, 1.8), "rust", bone="rightArm")
    return m


CREW = [deckhand(), gunner(), bosun()]
