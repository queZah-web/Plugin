import sys
from PIL import Image
from icons import ICONS
from kit import render
from models import BREAKER, NODES, SINGLE
ms = [m for v in NODES.values() for m in (v[0], v[2])] + list(SINGLE.values()) + [BREAKER]
sheet = Image.new("RGBA", (1200, 2220), "#6d7466")
for i, m in enumerate(ms):
    t = render([m], 7)
    sheet.paste(t, (i % 6 * 200, i // 6 * 210), t)
for i, im in enumerate(ICONS.values()):
    t = im.resize((80, 80), 0)
    sheet.paste(t, (10 + i % 12 * 98, 650 + i // 12 * 100), t)
from armour import SETS, doll
for i, k in enumerate(SETS):
    t = doll(k)
    sheet.paste(t, (20 + i * 280, 1140), t)
from models import CHARGES
for i, m in enumerate(CHARGES):
    t = render([m], 8, (200, 220), mid=(5, 8, 4)[i])
    sheet.paste(t, (580 + i * 200, 1140), t)
from hulls import HULLS
for t in range(1, 5):
    wall = Image.new("RGBA", (48, 32))
    for i in range(6):
        wall.paste(HULLS[t, 3 if i == 4 else 0], (i % 3 * 16, i // 3 * 16))
    sheet.paste(wall.resize((240, 160), 0), (10 + (t - 1) * 295, 1370))
from crew import CREW
from seabed import GROUND
for i, m in enumerate(CREW):
    t = render([m], 7, (230, 300), mid=15)
    sheet.paste(t, (10 + i * 230, 1560), t)
for i, im in enumerate(GROUND.values()):
    t = Image.new("RGBA", (32, 32))
    for k in range(4):
        t.paste(im, (k % 2 * 16, k // 2 * 16))
    t = t.resize((150, 150), 0)
    sheet.paste(t, (710 + i * 160, 1640), t)
from folk import CRAB, STALL, TRADERS
for i, m in enumerate(TRADERS):
    t = render([m], 6, (190, 300), mid=16)
    sheet.paste(t, (i * 185, 1900), t)
for x, m, k, h in ((740, CRAB, 5.4, 10), (1000, STALL, 8, 8)):
    t = render([m], k, (270 if m is CRAB else 200, 300), mid=h)
    sheet.paste(t, (x, 1900), t)
sheet.save(sys.argv[1])
