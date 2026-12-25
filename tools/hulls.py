"""Hull block faces: four tiers, each in four states of repair."""
import random
from PIL import Image
from kit import RAMP, blotch

CRACKS = [  # each stage adds to the one before
    [(3, 2), (4, 3), (4, 4), (5, 5), (11, 10), (12, 11), (12, 12)],
    [(6, 6), (6, 7), (7, 8), (3, 5), (2, 6), (10, 9), (9, 9), (13, 13), (11, 13), (10, 14)],
    [(8, 8), (8, 7), (9, 6), (10, 5), (10, 4), (11, 3), (1, 7), (1, 8), (7, 10), (6, 11), (6, 12), (5, 13), (13, 8), (14, 7), (7, 9), (12, 3)],
]


def face(tier):
    rnd = random.Random(500 + tier)
    n, n2 = blotch(16, 16, rnd), blotch(16, 16, rnd, 5)
    im = Image.new("RGBA", (16, 16))
    for y in range(16):
        for x in range(16):
            j = n[y][x] - .5
            if tier == 1:  # planks, lashed near both ends
                k = y // 4
                r, v = "wood", 2.5 + [.4, -.3, .2, -.1][k] + j * 1.2 + (y % 4 == 0) * .7 - (y % 4 == 3) * 1.5 - ((x * 3 + k * 7) % 11 == 0) * .6
                if x in (2, 3) and y % 4 != 3:
                    r, v = "rope", 2.6 + ((x + y) % 2) * .9
            elif tier == 2:  # dry-laid stone, uneven courses
                rows = [(0, 4, (0, 7, 12)), (4, 9, (3, 9)), (9, 12, (0, 5, 11)), (12, 16, (4, 13))]
                top, bot, joints = next(q for q in rows if q[0] <= y < q[1])
                stone = sum(x >= c for c in joints)
                r, v = "shale", 2.7 + [.5, -.4, .1, .3][(stone + top) % 4] + j * 1.6 + (y == top) * .7
                if y == bot - 1 or x in joints:
                    v = .7
            elif tier == 3:  # four plates and their rivets
                r, v = "iron", 2.8 + j * .9 + (x % 8 == 0) * .8 + (y % 8 == 0) * .8 - (x % 8 == 7) * 1.3 - (y % 8 == 7) * 1.3
                if (x % 8 in (2, 5)) and (y % 8 in (2, 5)):
                    v += 1.6
                elif n2[y][x] > .8:
                    r, v = "rust", v - .3
            else:  # overlapping armour with a brass strap
                r, v = "verdi", 2.9 + j * .7 + (y % 8 == 0) * 1.1 - (y % 8 == 7) * 1.7 - (x in (0,)) * .5
                if y in (3, 4):
                    r, v = "brass", 3.4 - (y == 4) * 1.2 + (x % 4 == 1) * 1.2
                elif y in (11, 12) and x % 5 == 2:
                    r, v = "steel", 4.2 - (y == 12) * 1.8
            im.putpixel((x, y), RAMP[r][max(0, min(5, round(v)))] + (255,))
    return im


def strained(im, stage):
    im = im.copy()
    for spots in CRACKS[:stage]:
        for x, y in spots:
            p = im.getpixel((x, y))
            im.putpixel((x, y), tuple(int(c * .32) for c in p[:3]) + (255,))
            if y + 1 < 16 and (x, y + 1) not in sum(CRACKS[:stage], []):
                q = im.getpixel((x, y + 1))
                im.putpixel((x, y + 1), tuple(min(255, int(c * 1.18)) for c in q[:3]) + (255,))
    return im


GLYPHS = {  # little plans for the mallet menu, on the 5x5 the piece covers
    "floor": ["#####"] * 5, "wall": [".....", "#####", "#####", "#####", "....."],
    "doorway": [".....", "#####", "##.##", "##.##", "....."], "port": [".....", "#####", "##.##", "#####", "....."],
    "stairs": [".....", "...##", "..###", ".####", "#####"], "upgrade": ["..#..", ".###.", "#####", ".###.", ".###."],
    "repair": ["..#..", "..#..", "#####", "..#..", "..#.."], "demolish": ["#...#", ".#.#.", "..#..", ".#.#.", "#...#"],
}


def glyph(name):
    ramp = {"upgrade": "verdi", "repair": "brass", "demolish": "signal"}.get(name, "wood")
    im = Image.new("RGBA", (16, 16))
    on = {(x, y) for y, row in enumerate(GLYPHS[name]) for x, c in enumerate(row) if c == "#"}
    for x, y in on:
        for i in range(3):
            for j in range(3):
                im.putpixel((x * 3 + i, y * 3 + j), RAMP[ramp][4 if j == 0 else 2 if j == 2 or i == 2 else 3] + (255,))
    return im


HULLS = {(t, s): strained(face(t), s) for t in range(1, 5) for s in range(4)}
