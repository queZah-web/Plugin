#!/usr/bin/env python3
"""Generates the models of the shadow army into SoloLeveling_RP. Usage: gen_models.py [--sheet DIR] [name...]"""
import json, os, sys
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import anim, army, core
RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "SoloLeveling_RP")


# where the camera looks for the portrait: centre and scale
PORTRAIT = {"wolf": ((0, 16, -14), 4.6), "ravager": ((0, 24, -26), 3.0), "spider": ((0, 10, -8), 3.0), "creeper": ((0, 24, 0), 4.0)}


def make(name):
    m = getattr(army, name)()
    geo, img, faces = core.build(m)
    os.makedirs(f"{RP}/textures/sl/army", exist_ok=True)
    json.dump(geo, open(f"{RP}/models/entity/s_{name}.geo.json", "w"), separators=(",", ":"))
    img.save(f"{RP}/textures/sl/army/{name}.png", optimize=True)
    json.dump(anim.client_entity(name, m), open(f"{RP}/entity/shadows/{name}.entity.json", "w"), indent=2)
    c, s = PORTRAIT.get(name, ((0, m.bones["head"].piv[1] + 3, 0), 3.6))
    core.render(m, [f for f in faces if f[0].name != "slash"], (128, 128), s * 2, 24, 8, c, bg=((30, 34, 66), (8, 8, 18))).resize((64, 64), 4).save(f"{RP}/textures/sl/shadows/{name}.png", optimize=True)
    if SHEET:
        big = name in ("iron_golem", "ravager", "warden", "wither_skeleton", "enderman")
        s, c = (5.2, (0, 24, 0)) if big else (7.4, (0, 17, 0))
        if name == "ravager": s, c = 5.2, (0, 20, 0)
        from PIL import Image
        o = Image.new("RGB", (620, 400))
        still = [f for f in faces if f[0].name != "slash"]
        for i, yaw in enumerate((28, 208)): o.paste(core.render(m, still, (310, 400), s, yaw, 12, c), (i * 310, 0))
        o.save(f"{SHEET}/{name}.png")
    d = geo["minecraft:geometry"][0]
    return f"{name}: {sum(len(b.get('cubes', [])) for b in d['bones'])} cubes, {len(d['bones'])} bones, {len(faces)} faces, texture {img.size}"


args = sys.argv[1:]; SHEET = None
if "--sheet" in args: i = args.index("--sheet"); SHEET = args[i + 1]; del args[i:i + 2]; os.makedirs(SHEET, exist_ok=True)
if __name__ == "__main__":
    json.dump(anim.animations(), open(f"{RP}/animations/sl_army.animation.json", "w"), separators=(",", ":"))
    os.makedirs(f"{RP}/animation_controllers", exist_ok=True)
    json.dump(anim.controllers(), open(f"{RP}/animation_controllers/sl_army.animation_controllers.json", "w"), indent=1)
    json.dump(anim.RENDER, open(f"{RP}/render_controllers/sl_army.render_controllers.json", "w"), indent=2)
    with Pool() as p: print(*p.imap(make, args or [f.__name__ for f in army.ALL]), sep="\n")
