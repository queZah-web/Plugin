"""Draws the chart of the ready-made world from the builder's own log. usage: map.py world.log out.png"""
import json, random, re, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
K, HALF, PAD = .5, 1600, 60
W = int(HALF * 2 * K) + PAD * 2
sites, wrecks, roads = [], [], []
for line in open(sys.argv[1]):
    m = re.search(r"\[W\] (site|wreck|road) (\{.*\})", line)
    if m: {"site": sites, "wreck": wrecks, "road": roads}[m[1]].append(json.loads(m[2]))
at = lambda x, z: (PAD + (x + HALF) * K, PAD + (z + HALF) * K)
rnd = random.Random(8)
noise = Image.new("L", (90, 90)); noise.putdata([rnd.randrange(256) for _ in range(8100)])
noise = noise.resize((W, W), Image.BICUBIC).filter(ImageFilter.GaussianBlur(6))
img = Image.composite(Image.new("RGB", (W, W), "#cdbb95"), Image.new("RGB", (W, W), "#b9a47b"), noise)
d = ImageDraw.Draw(img)
font = lambda n: ImageFont.load_default(n)
a, b = at(-HALF, -HALF), at(HALF, HALF)
for i in range(1, 6):
    v = PAD + i * (W - 2 * PAD) / 6
    d.line([(v, a[1]), (v, b[1])], fill="#a8946d"); d.line([(a[0], v), (b[0], v)], fill="#a8946d")
d.rectangle([*a, *b], outline="#3c2e1a", width=4)
for r in roads:
    p = [at(*q) for q in r["pts"]]
    d.line(p, fill="#5a4326", width=8, joint="curve"); d.line(p, fill="#e8d7ac", width=4, joint="curve")
for w in wrecks:
    x, y = at(w["x"], w["z"]); d.polygon([(x - 8, y - 2), (x + 8, y - 2), (x + 4, y + 4), (x - 5, y + 4)], fill="#7a5a34"); d.line([(x, y - 2), (x + 2, y - 9)], fill="#7a5a34", width=2)
NAME = dict(quay="Lantern Quay", den="The Keel", pens="Crab Pens", cistern="Rain Cistern", fair="Lantern Fair", lighthouse="Dead Lighthouse", drydock="Drydock", brineworks="Brineworks")
SAFE = {"quay", "den", "pens", "cistern", "fair"}
def tag(x, y, t, col, big):
    f = font(22 if big else 15); l = d.textlength(t, font=f)
    d.text((min(max(x - l / 2, PAD + 6), W - PAD - l - 6), y), t, font=f, fill=col, stroke_width=3, stroke_fill="#d8c8a2")
for s in sites:
    if "kind" not in s: continue
    x, y = at(s["x"], s["z"]); safe, big = s["kind"] in SAFE, s["kind"] in {"quay", "den", "pens", "fair"}
    n = 13 if big else 9
    if safe: d.ellipse([x - n, y - n, x + n, y + n], fill="#2f7d5a", outline="#1d2a22", width=3)
    else: d.polygon([(x, y - n - 2), (x + n + 2, y), (x, y + n + 2), (x - n - 2, y)], fill="#b4482a", outline="#2a1a12")
    tag(x, y + n + 3, NAME[s["kind"]], "#17452f" if safe else "#5e2212", big)
x, y = at(0, 0); d.regular_polygon((x, y, 13), 3, fill="#e0a030", outline="#2a1a12"); tag(x, y + 12, "Start", "#2a1a12", True)
d.text((PAD, 14), "HOLLOWTIDE: THE SEABED", font=font(32), fill="#2a1a12")
d.text((PAD, W - 44), "3200 x 3200    green: safe ground    red: guarded    ships: wrecks", font=font(20), fill="#2a1a12")
img.save(sys.argv[2])
print(len(sites), len(wrecks), len(roads))
