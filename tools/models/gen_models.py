#!/usr/bin/env python3
"""Generates the models of the shadow army into SoloLeveling_RP. Usage: gen_models.py [--sheet DIR] [name...]"""
import json, os, sys
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import army, core
RP = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "SoloLeveling_RP")


ARCHERS = {"skeleton", "stray", "ice_elf"}
BEASTS = {"wolf": "beast", "ravager": "beast", "spider": "spider", "creeper": "beast"}
# where the camera looks for the portrait: centre and scale
PORTRAIT = {"wolf": ((0, 16, -14), 4.6), "ravager": ((0, 24, -26), 3.0), "spider": ((0, 10, -8), 3.0), "creeper": ((0, 24, 0), 4.0)}


def client_entity(name):
    kind = BEASTS.get(name, "human")
    A = "animation.sl.army."
    attack = "shoot" if name in ARCHERS else kind + "_attack"
    return {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": f"sl:shadow_{name}", "materials": {"default": "entity_alphatest"},
        "textures": {"default": f"textures/sl/army/{name}"}, "geometry": {"default": f"geometry.sl.s_{name}"},
        "animations": {"walk": A + kind + "_walk", "idle": A + "idle", "attack": A + attack, "look": "animation.sl.look_at_target"},
        "scripts": {"animate": ["walk", "idle", "look", {"attack": "variable.attack_time > 0.0"}]},
        "render_controllers": ["controller.render.sl_army"], "enable_attachables": True}}}


def animations():
    """Few shared animations with cheap expressions: the whole army uses the same nine."""
    step = lambda a, s="": f"{s}math.cos(query.modified_distance_moved * 38.17) * {a} * query.modified_move_speed"
    rot = lambda *v: {"rotation": list(v)}
    hit = lambda a: f"{a} * math.sin(variable.attack_time * 180.0)"
    loop = lambda bones: {"loop": True, "bones": bones}
    spider = {}
    for i in range(8):
        k, right = i // 2, i % 2 == 0
        ph = 0 if (k + right) % 2 else 180
        spider[f"leg{i}"] = rot(0, f"math.cos(query.modified_distance_moved * 60.0 + {ph}) * 26 * query.modified_move_speed", f"{'-' if right else ''}math.max(0, math.sin(query.modified_distance_moved * 60.0 + {ph})) * 22 * query.modified_move_speed")
    A = "animation.sl.army."
    return {"format_version": "1.8.0", "animations": {
        A + "human_walk": loop({"rightLeg": rot(step(48), 0, 0), "leftLeg": rot(step(48, "-"), 0, 0), "rightArm": rot(step(26, "-"), 0, 0), "leftArm": rot(step(34), 0, 0),
                                "body": rot("query.modified_move_speed * 6.0", 0, 0)}),
        A + "beast_walk": loop({"leg0": rot(step(40), 0, 0), "leg1": rot(step(40, "-"), 0, 0), "leg2": rot(step(40, "-"), 0, 0), "leg3": rot(step(40), 0, 0)}),
        A + "spider_walk": loop(spider),
        A + "idle": loop({"aura": {"scale": [1, "1.0 + math.sin(query.life_time * 200.0) * 0.16", 1]},
                          "cape": rot("math.sin(query.life_time * 80.0) * 2.5 + query.modified_move_speed * 28.0", 0, 0),
                          "plume": rot("math.sin(query.life_time * 80.0) * 2.0 + query.modified_move_speed * 14.0", 0, 0),
                          "tail": rot("query.modified_move_speed * -24.0", "math.sin(query.life_time * 110.0) * 12.0", 0),
                          "rightWing": rot(0, "math.sin(query.life_time * 260.0) * 10.0", 0), "leftWing": rot(0, "math.sin(query.life_time * 260.0) * -10.0", 0)}),
        A + "human_attack": loop({"rightArm": rot(hit(-110.0), 0, 0), "body": rot(0, hit(-14.0), 0)}),
        A + "shoot": loop({"leftArm": rot(hit(-85.0), 0, 0), "rightArm": rot(hit(-80.0), hit(-24.0), 0)}),
        A + "beast_attack": loop({"head": rot(hit(-24.0), 0, 0), "body": {"position": [0, 0, hit(-4.0)]}}),
        A + "spider_attack": loop({"leg0": rot(0, 0, hit(38.0)), "leg1": rot(0, 0, hit(-38.0)), "body": {"position": [0, 0, hit(-4.0)]}}),
    }}


# Built-in weapons disappear while the shadow holds a real item in that hand.
RENDER = {"format_version": "1.8.0", "render_controllers": {"controller.render.sl_army": {
    "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"], "ignore_lighting": True,
    "part_visibility": [{"*": True}, {"weapon": "query.get_equipped_item_name('main_hand') == ''"}, {"bow": "query.get_equipped_item_name('main_hand') == ''"},
                        {"offweapon": "query.get_equipped_item_name('off_hand') == ''"}],
    "is_hurt_color": {"r": "0.5", "g": "0.2", "b": "1.0", "a": "0.5"}}}}


def make(name):
    m = getattr(army, name)()
    geo, img, faces = core.build(m)
    os.makedirs(f"{RP}/textures/sl/army", exist_ok=True)
    json.dump(geo, open(f"{RP}/models/entity/s_{name}.geo.json", "w"), separators=(",", ":"))
    img.save(f"{RP}/textures/sl/army/{name}.png", optimize=True)
    json.dump(client_entity(name), open(f"{RP}/entity/shadows/{name}.entity.json", "w"), indent=2)
    c, s = PORTRAIT.get(name, ((0, m.bones["head"].piv[1] + 3, 0), 3.6))
    core.render(m, faces, (128, 128), s * 2, 24, 8, c, bg=((30, 34, 66), (8, 8, 18))).resize((64, 64), 4).save(f"{RP}/textures/sl/shadows/{name}.png", optimize=True)
    if SHEET:
        big = name in ("iron_golem", "ravager", "warden", "wither_skeleton", "enderman")
        s, c = (5.2, (0, 24, 0)) if big else (7.4, (0, 17, 0))
        if name == "ravager": s, c = 5.2, (0, 20, 0)
        from PIL import Image
        o = Image.new("RGB", (620, 400))
        for i, yaw in enumerate((28, 208)): o.paste(core.render(m, faces, (310, 400), s, yaw, 12, c), (i * 310, 0))
        o.save(f"{SHEET}/{name}.png")
    d = geo["minecraft:geometry"][0]
    return f"{name}: {sum(len(b.get('cubes', [])) for b in d['bones'])} cubes, {len(d['bones'])} bones, {len(faces)} faces, texture {img.size}"


args = sys.argv[1:]; SHEET = None
if "--sheet" in args: i = args.index("--sheet"); SHEET = args[i + 1]; del args[i:i + 2]; os.makedirs(SHEET, exist_ok=True)
if __name__ == "__main__":
    json.dump(animations(), open(f"{RP}/animations/sl_army.animation.json", "w"), indent=1)
    json.dump(RENDER, open(f"{RP}/render_controllers/sl_army.render_controllers.json", "w"), indent=2)
    with Pool() as p: print(*p.imap(make, args or [f.__name__ for f in army.ALL]), sep="\n")
