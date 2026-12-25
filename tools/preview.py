import sys
from PIL import Image
from icons import ICONS
from kit import render
from models import BREAKER, NODES, SINGLE
ms = [m for v in NODES.values() for m in (v[0], v[2])] + list(SINGLE.values()) + [BREAKER]
sheet = Image.new("RGBA", (1200, 1180), "#6d7466")
for i, m in enumerate(ms):
    t = render([m], 7)
    sheet.paste(t, (i % 6 * 200, i // 6 * 210), t)
for i, im in enumerate(ICONS.values()):
    t = im.resize((80, 80), 0)
    sheet.paste(t, (10 + i % 12 * 98, 650 + i // 12 * 100), t)
from armour import SETS, doll
for i, k in enumerate(SETS):
    t = doll(k)
    sheet.paste(t, (620 + i * 280, 420), t)
sheet.save(sys.argv[1])
