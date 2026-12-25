"""Animations of the shadow army: shared walk/idle cycles, one keyframed attack per weapon move,
animation controllers, client entities. `pose()` evaluates everything for the preview.

Rotations (degrees): arm x- raises it forward, y+ turns it to the entity's right, z+ lifts the right arm outward.
knee x+ bends backwards, elbow x- bends forwards."""
import math, re

A, C = "animation.sl.army.", "controller.animation.sl.army."
ARCHERS = ("skeleton", "stray", "ice_elf")
KIND = {"wolf": "beast", "ravager": "beast", "spider": "spider", "creeper": "crawler"}
# Heavy fighters wind up: the game deals the damage at the moment the weapon lands (behavior.delayed_attack).
HEAVY = {"iron_golem": (1.0, .45), "ravager": (1.0, .4), "orc": (1.0, .4), "vindicator": (1.0, .4)}  # seconds, part of it before the hit
FAST = (.5, .12)  # the others strike at once: length, moment of the hit

# The two alternating moves of every shadow.
MOVES = {
    "zombie": ("sweepR", "sweepL"), "husk": ("reapR", "chop"), "drowned": ("thrust", "thrustHigh"), "goblin": ("stabR", "stabL"),
    "skeleton": ("stabR", "kick"), "stray": ("stabR", "kick"), "ice_elf": ("stabR", "kick"),
    "enderman": ("clawR", "clawL"), "warden": ("clawR", "flurry"), "wither_skeleton": ("sweepR", "greatchop"),
    "orc": ("greatchop", "reapR"), "vindicator": ("greatchop", "sweepR"), "iron_golem": ("chop", "bash"),
    "wolf": ("bite", "pounce"), "ravager": ("maul", "headslam"), "spider": ("impale", "fangs"), "creeper": ("headbutt", "headbutt"),
}
SOUND = {"wither_skeleton": "game.player.attack.nodamage", "warden": "game.player.attack.nodamage", "orc": "game.player.attack.nodamage",
         "vindicator": "game.player.attack.nodamage", "iron_golem": "mob.irongolem.throw", "ravager": "mob.ravager.bite"}


def mirror(p):
    """Same move with the other side of the body."""
    sw = lambda n: n.replace("right", "#").replace("left", "right").replace("#", "left")
    return {sw(b): tuple((x, -y, -z) for x, y, z in v) for b, v in p.items()}


# bone: (wind-up, hit, follow-through). "@" = position. "slash" is the quad of light: (tilt, sweep, roll).
SWEEP_R = {"rightArm": ((-62, 62, 14), (-88, -10, 0), (-74, -58, 0)), "rightForearm": ((-48, 0, 0), (-6, 0, 0), (-18, 0, 0)), "weapon": ((20, 0, 0), (62, 0, 0), (58, 0, 0)),
           "leftArm": ((-30, 10, 0), (22, 0, -14), (30, 0, -18)), "leftForearm": ((-40, 0, 0), (-30, 0, 0), (-20, 0, 0)), "body": ((-3, 26, 0), (8, -12, 0), (10, -34, 0)), "head": ((0, -20, 0), (-6, 10, 0), (-8, 26, 0)),
           "leftLeg": ((-16, 0, 0), (-26, 0, 0), (-24, 0, 0)), "leftShin": ((14, 0, 0), (18, 0, 0), (18, 0, 0)), "rightLeg": ((8, 0, 0), (20, 0, 0), (22, 0, 0)), "@root": ((0, -.5, 1), (0, -1.4, -2.5), (0, -1.4, -3)), "slash": ((4, 70, 0), (4, 10, 0), (4, -50, 0))}
POSES = {
    "sweepR": SWEEP_R,
    "sweepL": {**SWEEP_R, "rightArm": ((-78, -66, 0), (-88, 0, 0), (-70, 58, 12)), "rightForearm": ((-50, 0, 0), (-8, 0, 0), (-12, 0, 0)), "body": ((4, -32, 0), (8, 6, 0), (6, 28, 0)), "head": ((-2, 24, 0), (-6, -4, 0), (-4, -22, 0)),
               "slash": ((-8, -65, 14), (-8, 0, 14), (-8, 55, 14))},
    "reapR": {**SWEEP_R, "rightArm": ((-50, 78, 20), (-80, 0, 0), (-66, -66, 0)), "leftArm": ((-56, 30, 0), (-70, -20, 0), (-50, -50, 0)), "body": ((-4, 38, 0), (10, -14, 0), (12, -46, 0)), "slash": ((8, 80, 0), (8, 5, 0), (8, -65, 0)), "weapon": ((30, 0, 0), (72, 0, 0), (76, 0, 0))},
    "chop": {"rightArm": ((-172, 0, 10), (-78, -8, 0), (-34, -14, 0)), "rightForearm": ((-46, 0, 0), (-8, 0, 0), (-10, 0, 0)), "weapon": ((-10, 0, 0), (52, 0, 0), (50, 0, 0)), "leftArm": ((-34, 0, 0), (18, 0, -12), (26, 0, -14)), "leftForearm": ((-30, 0, 0), (-24, 0, 0), (-18, 0, 0)),
             "body": ((-12, 10, 0), (14, -6, 0), (22, -10, 0)), "head": ((6, -6, 0), (-10, 4, 0), (-14, 6, 0)), "leftLeg": ((-14, 0, 0), (-28, 0, 0), (-28, 0, 0)), "leftShin": ((14, 0, 0), (22, 0, 0), (24, 0, 0)), "rightLeg": ((6, 0, 0), (18, 0, 0), (20, 0, 0)), "@root": ((0, .5, 1), (0, -1.6, -2.5), (0, -2, -3)),
             "slash": ((0, 70, 90), (0, 5, 90), (0, -45, 90))},
    "thrust": {"rightArm": ((18, 10, 10), (-102, 4, 0), (-104, 0, 0)), "rightForearm": ((-86, 0, 0), (-4, 0, 0), (-2, 0, 0)), "weapon": ((50, 0, 0), (70, 0, 0), (70, 0, 0)), "leftArm": ((-54, 0, 0), (20, 0, -14), (26, 0, -16)), "leftForearm": ((-30, 0, 0), (-30, 0, 0), (-20, 0, 0)),
               "body": ((2, 32, 0), (12, -26, 0), (14, -30, 0)), "head": ((0, -26, 0), (-8, 22, 0), (-10, 26, 0)), "leftLeg": ((-10, 0, 0), (-34, 0, 0), (-34, 0, 0)), "leftShin": ((10, 0, 0), (26, 0, 0), (26, 0, 0)), "rightLeg": ((10, 0, 0), (26, 0, 0), (28, 0, 0)), "@root": ((0, -.6, 2), (0, -2, -4.5), (0, -2, -5))},
    "clawR": {"rightArm": ((-120, 50, 24), (-92, -8, 0), (-58, -52, 0)), "rightForearm": ((-50, 0, 0), (-10, 0, 0), (-20, 0, 0)), "leftArm": ((-20, 0, -24), (10, 0, -30), (20, 0, -34)), "leftForearm": ((-50, 0, 0), (-50, 0, 0), (-40, 0, 0)), "body": ((-6, 24, 0), (14, -14, 0), (18, -32, 0)),
              "head": ((2, -18, 0), (-10, 10, 0), (-12, 24, 0)), "leftLeg": ((-14, 0, 0), (-28, 0, 0), (-28, 0, 0)), "leftShin": ((16, 0, 0), (22, 0, 0), (22, 0, 0)), "rightLeg": ((8, 0, 0), (22, 0, 0), (24, 0, 0)), "@root": ((0, 0, 1), (0, -1.6, -3), (0, -1.8, -3.5)), "slash": ((-6, 62, -38), (-6, 5, -38), (-6, -52, -38))},
    "flurry": {"rightArm": ((-130, 40, 30), (-86, -34, 0), (-40, -58, 0)), "leftArm": ((-130, -40, -30), (-86, 34, 0), (-40, 58, 0)), "rightForearm": ((-40, 0, 0), (-8, 0, 0), (-20, 0, 0)), "leftForearm": ((-40, 0, 0), (-8, 0, 0), (-20, 0, 0)), "body": ((-14, 0, 0), (18, 0, 0), (24, 0, 0)), "head": ((10, 0, 0), (-14, 0, 0), (-18, 0, 0)),
               "rightLeg": ((10, 0, 0), (-18, 0, 0), (-18, 0, 0)), "rightShin": ((20, 0, 0), (22, 0, 0), (22, 0, 0)), "leftLeg": ((10, 0, 0), (20, 0, 0), (20, 0, 0)), "rightWing": ((0, 30, 0), (0, -14, 0), (0, 0, 0)), "leftWing": ((0, -30, 0), (0, 14, 0), (0, 0, 0)), "@root": ((0, 4, 1), (0, 0, -4), (0, -1.4, -4.5)), "slash": ((0, 60, 90), (0, 0, 90), (0, -50, 90))},
    "bash": {"leftArm": ((-20, -30, -20), (-84, 44, 0), (-86, 50, 0)), "leftForearm": ((-70, 0, 0), (-34, 0, 0), (-30, 0, 0)), "rightArm": ((-20, 0, 8), (24, 0, 12), (28, 0, 12)), "rightForearm": ((-30, 0, 0), (-30, 0, 0), (-24, 0, 0)), "body": ((-4, -30, 0), (14, 24, 0), (16, 30, 0)), "head": ((0, 24, 0), (-10, -20, 0), (-12, -24, 0)),
             "rightLeg": ((-10, 0, 0), (-30, 0, 0), (-30, 0, 0)), "rightShin": ((10, 0, 0), (24, 0, 0), (24, 0, 0)), "leftLeg": ((8, 0, 0), (22, 0, 0), (24, 0, 0)), "@root": ((0, -1, 2), (0, -2, -5), (0, -2, -5.5))},
    "kick": {"rightLeg": ((24, 0, 0), (-82, 0, 0), (-70, 0, 0)), "rightShin": ((60, 0, 0), (4, 0, 0), (20, 0, 0)), "body": ((4, 10, 0), (-14, -8, 0), (-10, -6, 0)), "head": ((-2, -8, 0), (10, 6, 0), (8, 4, 0)), "rightArm": ((-20, 0, 10), (24, 0, 26), (20, 0, 20)), "leftArm": ((14, 0, -10), (-30, 0, -26), (-24, 0, -20)), "leftShin": ((8, 0, 0), (10, 0, 0), (10, 0, 0)), "@root": ((0, -.5, 1), (0, 0, -1.5), (0, 0, -1.5))},
    # beasts
    "bite": {"head": ((-26, 0, 0), (12, 0, 0), (18, 0, 8)), "jaw": ((40, 0, 0), (44, 0, 0), (0, 0, 0)), "body": ((8, 0, 0), (-4, 0, 0), (-2, 0, 0)), "@body": ((0, -1.5, 2.5), (0, 0, -5), (0, 0, -4)), "leg2": ((-14, 0, 0), (24, 0, 0), (18, 0, 0)), "leg3": ((-14, 0, 0), (24, 0, 0), (18, 0, 0)), "tail": ((-20, 0, 0), (-40, 0, 0), (-20, 0, 0))},
    "pounce": {"body": ((10, 0, 0), (-26, 0, 0), (-10, 0, 0)), "@body": ((0, -2.5, 3), (0, 5, -6), (0, 1, -6)), "leg0": ((-10, 0, 0), (-64, 0, 0), (-20, 0, 0)), "leg1": ((-10, 0, 0), (-58, 0, 0), (-10, 0, 0)), "leg0_low": ((20, 0, 0), (-20, 0, 0), (0, 0, 0)), "leg1_low": ((20, 0, 0), (-20, 0, 0), (0, 0, 0)), "leg2": ((-22, 0, 0), (40, 0, 0), (14, 0, 0)), "leg3": ((-22, 0, 0), (40, 0, 0), (14, 0, 0)),
               "head": ((-10, 0, 0), (22, 0, 0), (10, 0, 0)), "jaw": ((20, 0, 0), (42, 0, 0), (0, 0, 0)), "slash": ((0, 50, -60), (0, 0, -60), (0, -40, -60))},
    "maul": {"body": ((-14, 14, 0), (-4, -8, 0), (4, -14, 0)), "@body": ((0, 3, 1), (0, 0, -5), (0, -1, -5)), "leg0": ((-86, 30, 0), (-70, -20, 0), (-30, -36, 0)), "leg0_low": ((-20, 0, 0), (-10, 0, 0), (0, 0, 0)), "leg1": ((10, 0, 0), (10, 0, 0), (4, 0, 0)), "leg2": ((14, 0, 0), (14, 0, 0), (0, 0, 0)), "leg3": ((14, 0, 0), (14, 0, 0), (0, 0, 0)),
             "head": ((-6, -14, 0), (6, 10, 0), (2, 16, 0)), "jaw": ((26, 0, 0), (32, 0, 0), (6, 0, 0)), "slash": ((-4, 60, -24), (-4, 0, -24), (-4, -55, -24))},
    "headslam": {"head": ((-38, 0, 0), (26, 0, 0), (30, 0, 0)), "jaw": ((38, 0, 0), (30, 0, 0), (0, 0, 0)), "body": ((-12, 0, 0), (8, 0, 0), (8, 0, 0)), "@body": ((0, 2, 3), (0, -2, -7), (0, -2, -6)), "leg0": ((-16, 0, 0), (-12, 0, 0), (-8, 0, 0)), "leg1": ((-16, 0, 0), (-12, 0, 0), (-8, 0, 0)), "leg2": ((10, 0, 0), (-6, 0, 0), (-8, 0, 0)), "leg3": ((10, 0, 0), (-6, 0, 0), (-8, 0, 0))},
    "impale": {"body": ((-16, 0, 0), (6, 0, 0), (8, 0, 0)), "@body": ((0, 3, 2), (0, 0, -5), (0, -1, -5)), "leg0": ((0, -14, 44), (0, -44, -6), (0, -44, -10)), "leg1": ((0, 14, -44), (0, 44, 6), (0, 44, 10)), "leg0_tip": ((0, 0, 50), (0, 0, 34), (0, 0, 10)), "leg1_tip": ((0, 0, -50), (0, 0, -34), (0, 0, -10)), "head": ((14, 0, 0), (-4, 0, 0), (-4, 0, 0))},
    "fangs": {"head": ((-30, 0, 0), (22, 0, 0), (26, 0, 0)), "body": ((8, 0, 0), (-6, 0, 0), (-4, 0, 0)), "@body": ((0, -1.5, 3), (0, 1, -6), (0, 0, -6)), "leg0": ((0, 14, 18), (0, -10, 14), (0, -10, 0)), "leg1": ((0, -14, -18), (0, 10, -14), (0, 10, 0))},
    "headbutt": {"body": ((-20, 0, 0), (32, 0, 0), (26, 0, 0)), "head": ((-14, 0, 0), (12, 0, 0), (8, 0, 0)), "@root": ((0, 0, 2), (0, 0, -5), (0, 0, -4)), "leg2": ((12, 0, 0), (-22, 0, 0), (-16, 0, 0)), "leg3": ((-6, 0, 0), (16, 0, 0), (10, 0, 0))},
}
POSES["thrustHigh"] = {**POSES["thrust"], "rightArm": ((-150, 10, 14), (-112, 0, 0), (-100, -4, 0)), "rightForearm": ((-60, 0, 0), (-4, 0, 0), (-4, 0, 0)), "weapon": ((96, 0, 0), (74, 0, 0), (72, 0, 0)), "body": ((-8, 24, 0), (18, -20, 0), (22, -26, 0))}
POSES["stabR"] = {**POSES["thrust"], "rightForearm": ((-100, 0, 0), (-8, 0, 0), (-4, 0, 0)), "weapon": ((40, 0, 0), (64, 0, 0), (64, 0, 0))}
POSES["stabL"] = {("offweapon" if b == "weapon" else b): v for b, v in mirror(POSES["stabR"]).items()}
POSES["clawL"] = mirror(POSES["clawR"])
# two-handed overhead blow: like chop, the left hand joins the grip
POSES["greatchop"] = {**POSES["chop"], "leftArm": ((-160, 34, 0), (-74, 40, 0), (-34, 36, 0)), "leftForearm": ((-50, 0, 0), (-14, 0, 0), (-16, 0, 0)), "body": ((-18, 0, 0), (18, 0, 0), (28, 0, 0)), "head": ((10, 0, 0), (-14, 0, 0), (-20, 0, 0)), "@root": ((0, 1, 1.5), (0, -2.2, -3), (0, -2.8, -3.5))}


def attack(move, length, hit, sound=False):
    bones, k = {}, lambda t: f"{t:.3f}".rstrip("0").rstrip(".") if t else "0.0"
    wind, follow = round(hit * .55, 3), round(hit + (length - hit) * .28, 3)
    for b, (w, h, f) in POSES[move].items():
        name, ch = b.lstrip("@"), "position" if b[0] == "@" else "rotation"
        if name == "slash":
            keys = {"0.0": list(w), k(wind): list(w), k(hit): list(h), k(follow): list(f)}
        else:
            keys = {"0.0": [0, 0, 0], k(wind): {"pre": list(w), "post": list(w)}, k(hit): list(h), k(follow): {"pre": list(f), "post": list(f), "lerp_mode": "catmullrom"}, k(length): [0, 0, 0]}
        bones.setdefault(name, {})[ch] = keys
        if name == "weapon": bones["rightItem"] = {"rotation": keys}  # a real item turns in the hand the same way
    a = {"animation_length": length, "bones": bones}
    if "slash" in bones: a["timeline"] = {k(round(wind + (hit - wind) * .35, 3)): "variable.slash = 1.0;", k(round(hit + (follow - hit) * .9, 3)): "variable.slash = 0.0;"}
    if sound: a["sound_effects"] = {k(wind): [{"effect": "swing"}]}
    return a


ACTIVE = "(variable.attack_time > 0.0 || query.is_delayed_attacking)"


def animations():
    rot = lambda *v: {"rotation": list(v)}
    loop = lambda bones: {"loop": True, "bones": bones}
    c, s = "math.cos(variable.step)", "math.sin(variable.step)"
    mv = "variable.mv"
    free = f"{mv} * variable.calm"  # arms swing less during an attack
    out = {
        "human_walk": loop({
            "root": {"position": [0, f"-math.pow({c}, 2) * variable.drop * {mv} * {mv}", 0]},
            "rightLeg": rot(f"{c} * variable.stride * {mv}", 0, 0), "leftLeg": rot(f"-{c} * variable.stride * {mv}", 0, 0),
            "rightShin": rot(f"(math.max(0.0, {s}) * 52.0 + 6.0) * {mv}", 0, 0), "leftShin": rot(f"(math.max(0.0, -{s}) * 52.0 + 6.0) * {mv}", 0, 0),
            "rightArm": rot(f"-{c} * variable.swing * {free}", 0, 0), "leftArm": rot(f"{c} * variable.swing * 1.3 * {free}", 0, 0),
            "rightForearm": rot(f"-(14.0 + math.max(0.0, {c}) * 16.0) * {free}", 0, 0), "leftForearm": rot(f"-(18.0 + math.max(0.0, -{c}) * 22.0) * {free}", 0, 0),
            "body": rot(f"variable.lean * {mv}", f"{c} * 6.0 * {mv}", f"{s} * variable.sway * {mv}"), "head": rot(f"-variable.lean * {mv}", f"{c} * -6.0 * {mv}", 0)}),
        "beast_walk": loop({
            "root": {"position": [0, f"math.sin(variable.step * 2.0) * 0.7 * {mv}", 0]}, "body": rot(f"{s} * 3.0 * {mv}", 0, f"{c} * variable.sway * {mv}"), "head": rot(f"{s} * -4.0 * {mv}", 0, 0),
            **{f"leg{i}": rot(f"{'' if i in (0, 3) else '-'}{c} * variable.stride * {mv}", 0, 0) for i in range(4)},
            **{f"leg{i}_low": rot(f"math.max(0.0, {'' if i in (0, 3) else '-'}{s}) * {40 if i < 2 else 30}.0 * {mv}", 0, 0) for i in range(4)}}),
        "crawler_walk": loop({"body": rot(f"5.0 * {mv}", 0, f"{s} * 5.0 * {mv}"), "root": {"position": [0, f"math.abs({s}) * 0.8 * {mv}", 0]},
                              **{f"leg{i}": rot(f"{'' if i in (0, 3) else '-'}{c} * 40.0 * {mv}", 0, 0) for i in range(4)}}),
        "spider_walk": loop({"body": {"position": [0, f"math.sin(variable.step * 2.0) * 0.5 * {mv}", 0]}}),
        "human_idle": loop({
            "body": rot("math.sin(variable.breath) * 1.2 + 1.0", 0, 0), "head": rot("math.sin(variable.breath) * -1.2", 0, 0),
            "rightArm": rot("math.sin(variable.breath + 40.0) * 1.5", 0, "math.sin(variable.breath) * 1.8"), "leftArm": rot("math.sin(variable.breath + 40.0) * 1.5", 0, "math.sin(variable.breath) * -1.8"),
            "rightForearm": rot("-10.0 + math.sin(variable.breath) * 1.5", 0, 0), "leftForearm": rot("-12.0 + math.sin(variable.breath) * 1.5", 0, 0),
            "weapon": rot(f"8.0 + {mv} * 14.0 * variable.calm", 0, 0),
            "cape": rot(f"math.sin(variable.breath * 1.3) * 2.0 + {mv} * 26.0 + {s} * 4.0 * {mv}", 0, 0), "plume": rot(f"math.sin(variable.breath * 1.3) * 2.0 + {mv} * 14.0", 0, 0)}),
        "beast_idle": loop({"body": {"position": [0, "math.sin(variable.breath) * 0.25", 0]}, "head": rot("math.sin(variable.breath) * 2.0", 0, 0), "jaw": rot("4.0 + math.sin(variable.breath) * 4.0", 0, 0),
                            "tail": rot(f"{mv} * -26.0", "math.sin(variable.breath * 1.5) * 12.0", 0)}),
        "spider_idle": loop({"body": rot("math.sin(variable.breath) * 1.5", 0, 0), "head": rot(0, 0, "math.sin(variable.breath * 1.7) * 2.0")}),
        "crawler_idle": loop({"head": rot("math.sin(variable.breath) * 2.0", 0, "math.sin(variable.breath * 0.7) * 3.0")}),
        "bow": loop({"rightItem": {"scale": f"{HAND} == 'bow' ? 0.0 : 1.0"}}),  # the war bow of the model is shown instead
        "aura": loop({"aura": {"scale": [1, "1.0 + math.sin(query.life_time * 200.0) * 0.16", 1]}}),
        "wings": loop({"rightWing": rot(0, "math.sin(query.life_time * 260.0) * (6.0 + variable.mv * 14.0)", 0), "leftWing": rot(0, "math.sin(query.life_time * 260.0) * -(6.0 + variable.mv * 14.0)", 0)}),
        # the soldier climbs out of its own shadow
        "rise": {"animation_length": 1.0, "bones": {
            "root": {"position": {"0.0": [0, -46, 0], "0.75": [0, 1, 0], "1.0": [0, 0, 0]}},
            "head": {"rotation": {"0.0": [38, 0, 0], "0.6": [32, 0, 0], "1.0": [0, 0, 0]}}, "body": {"rotation": {"0.0": [16, 0, 0], "0.6": [12, 0, 0], "1.0": [0, 0, 0]}},
            "aura": {"position": {"0.0": [0, 46, 0], "0.75": [0, -1, 0], "1.0": [0, 0, 0]}, "scale": {"0.0": [1.5, 2.6, 1.5], "0.75": [1.3, 2.0, 1.3], "1.0": [1, 1, 1]}}}},
        "sink": {"animation_length": .6, "loop": "hold_on_last_frame", "bones": {"root": {"position": {"0.0": [0, 0, 0], "0.6": [0, -60, 0]}}, "aura": {"position": {"0.0": [0, 0, 0], "0.6": [0, 60, 0]}, "scale": {"0.0": [1, 1, 1], "0.3": [1.4, 2.4, 1.4], "0.6": [1, .2, 1]}}}},
        "swell": {"animation_length": 1.5, "bones": {"root": {"scale": {"0.0": [1, 1, 1], "0.4": [1.08, 1.04, 1.08], "0.6": [1.02, 1, 1.02], "1.0": [1.18, 1.1, 1.18], "1.15": [1.08, 1.04, 1.08], "1.5": [1.4, 1.25, 1.4]}}, "body": {"rotation": {"0.0": [0, 0, 0], "1.5": [-10, 0, 0]}}}},
        # drawing the bow: right arm holds it out, left hand pulls the string; both follow the target
        "aim": loop({"rightArm": rot("query.target_x_rotation - 88.0", "query.target_y_rotation - 6.0", 0), "rightForearm": rot(10.0, 0, 0),
                     "leftArm": rot("query.target_x_rotation - 86.0 + math.sin(variable.attack_time * 180.0) * 16.0", "query.target_y_rotation + 44.0 - math.sin(variable.attack_time * 180.0) * 60.0", 0), "leftForearm": rot("-46.0 + math.sin(variable.breath * 3.0) * 1.5", 0, 0),
                     "body": rot(0, -10.0, 0), "head": rot(0, 10.0, 0), "rightLeg": rot(-8.0, 0, 0), "leftLeg": rot(8.0, 0, 0)}),
    }
    for i in range(8):
        k, right = i // 2, i % 2 == 0
        ph = 0 if (k + right) % 2 else 180
        q = f"variable.step * 1.6 + {ph}.0"
        out["spider_walk"]["bones"][f"leg{i}"] = rot(0, f"math.cos({q}) * 22.0 * {mv}", f"math.max(0.0, math.sin({q})) * {20 if right else -20}.0 * {mv}")
    for name, ms in MOVES.items():
        L, h = (HEAVY[name][0], round(HEAVY[name][0] * HEAVY[name][1], 3)) if name in HEAVY else FAST
        for m in ms:
            out[f"{m}_{'heavy' if name in HEAVY else 'fast'}" + (f"_{name}" if name in SOUND else "")] = attack(m, L, h, name in SOUND)
    # working: the same blow again and again / bending down to the ground
    for kind, m in WORK.items():
        a = attack(m, .8, .4)
        a["bones"].pop("slash", None); a.pop("timeline", None); a["loop"] = True
        out[f"{kind}_work"] = a
    bend = lambda t: {"0.0": [0, 0, 0], "0.2": t, "0.55": t, "0.8": [0, 0, 0]}
    out["human_pick"] = {"animation_length": .8, "loop": True, "bones": {
        "root": {"position": bend([0, -4, 0])}, "body": {"rotation": bend([42, 0, 0])}, "head": {"rotation": bend([-14, 0, 0])},
        "rightArm": {"rotation": bend([-62, 0, 0])}, "leftArm": {"rotation": bend([-30, 0, 0])}, "rightForearm": {"rotation": bend([-14, 0, 0])},
        "rightLeg": {"rotation": bend([-46, 0, 0])}, "rightShin": {"rotation": bend([74, 0, 0])}, "leftLeg": {"rotation": bend([-10, 0, 0])}, "leftShin": {"rotation": bend([52, 0, 0])}}}
    out["beast_pick"] = {"animation_length": .8, "loop": True, "bones": {"head": {"rotation": bend([34, 0, 0])}, "jaw": {"rotation": bend([26, 0, 0])}, "body": {"rotation": bend([6, 0, 0])}}}
    return {"format_version": "1.8.0", "animations": {A + k: v for k, v in out.items()}}


WORK = {"human": "chop", "beast": "bite", "bear": "maul", "spider": "impale", "crawler": "headbutt"}
BUSY = "query.property('sl:work')"


def controllers():
    hit = lambda nxt, me: {"animations": [me], "transitions": [{nxt: f"query.all_animations_finished && !{ACTIVE}"}], "blend_transition": .08}
    clear = {"on_entry": ["variable.slash = 0.0;"], "blend_transition": .1}
    base = {"rise": {"animations": ["rise"], "transitions": [{"ready": "query.all_animations_finished"}]},
            "ready": {**clear, "transitions": [{"first": ACTIVE}]}, "first": hit("ready_b", "hit_a"),
            "ready_b": {**clear, "transitions": [{"second": ACTIVE}]}, "second": hit("ready", "hit_b")}
    # working comes first; a new job starts from the calm state
    for r in ("ready", "ready_b"): base[r]["transitions"] = [{"work": f"{BUSY} == 1"}, {"pick": f"{BUSY} == 2"}, *base[r]["transitions"]]
    for r in ("first", "second"): base[r]["transitions"].insert(0, {"ready": f"{BUSY} > 0"})
    base["work"] = {"animations": ["work"], "transitions": [{"ready": f"{BUSY} != 1"}], "blend_transition": .12}
    base["pick"] = {"animations": ["pick"], "transitions": [{"ready": f"{BUSY} != 2"}], "blend_transition": .12}
    aim = "query.facing_target_to_range_attack"
    bow = {**base, "aim": {"animations": ["aim"], "transitions": [{"ready": f"!{aim}"}], "blend_transition": .2}}
    for r in ("ready", "ready_b"): bow[r] = {**bow[r], "transitions": [*bow[r]["transitions"][:2], {"aim": aim}, *bow[r]["transitions"][2:]]}
    return {"format_version": "1.10.0", "animation_controllers": {C + "fight": {"initial_state": "rise", "states": base}, C + "archer": {"initial_state": "rise", "states": bow}}}


def constants(name, m):
    """Per-shadow gait: big ones take long, slow, heavy steps."""
    leg = getattr(m, "leg", {"wolf": 12, "ravager": 17, "spider": 10, "creeper": 7}.get(name, 12))
    big = name in ("iron_golem", "ravager", "orc")
    stride = {"goblin": 48, "iron_golem": 30, "ravager": 30, "orc": 34, "warden": 40, "wolf": 44, "enderman": 28}.get(name, 38)
    v = {"stride": stride, "swing": {"enderman": 12, "iron_golem": 18}.get(name, 24), "sway": 5 if big else 2.5, "lean": {"goblin": 12, "warden": 12, "enderman": 10, "iron_golem": 4}.get(name, 7),
         "drop": round(leg * (1 - math.cos(math.radians(stride))) * .8, 2), "rate": round(38.17 * min(1.25, max(.62, 14 / leg)), 2)}
    return v


def client_entity(name, m):
    kind = KIND.get(name, "human")
    v = constants(name, m)
    sfx = ("_heavy" if name in HEAVY else "_fast") + (f"_{name}" if name in SOUND else "")
    a, b = MOVES[name]
    anims = {"walk": A + kind + "_walk", "idle": A + kind + "_idle", "aura": A + "aura", "look": "animation.sl.look_at_target", "rise": A + "rise", "hit_a": A + a + sfx, "hit_b": A + b + sfx,
             "work": A + ("bear" if name == "ravager" else kind) + "_work", "pick": A + ("human" if kind == "human" else "beast") + "_pick",
             "fight": C + ("archer" if name in ARCHERS else "fight")}
    run = ["walk", "idle", "aura", "look", "fight"]
    if name in ARCHERS: anims.update(aim=A + "aim", bow=A + "bow"); run.insert(3, "bow")
    if name == "warden": anims["wings"] = A + "wings"; run.insert(3, "wings")
    d = {"identifier": f"sl:shadow_{name}", "materials": {"default": "entity_alphatest"}, "textures": {"default": f"textures/sl/army/{name}"}, "geometry": {"default": f"geometry.sl.s_{name}"},
         "animations": anims, "scripts": {
             "initialize": ["variable.slash = 0.0;", "variable.calm = 1.0;"] + [f"variable.{k} = {float(x)};" for k, x in v.items() if k != "rate"],
             "pre_animation": [f"variable.step = query.modified_distance_moved * {v['rate']};", "variable.mv = math.min(1.0, query.modified_move_speed);", "variable.breath = query.life_time * 80.0;", f"variable.calm = ({ACTIVE} || {BUSY} > 0) ? 0.2 : 1.0;"],
             "animate": run},
         "render_controllers": ["controller.render.sl_army"], "enable_attachables": True}
    if name in SOUND: d["sound_effects"] = {"swing": SOUND[name]}
    return {"format_version": "1.10.0", "minecraft:client_entity": {"description": d}}


# Built-in weapons disappear while the shadow holds a real item in that hand; the war bow stands in for the bow item.
HAND = "query.get_equipped_item_name('main_hand')"
RENDER = {"format_version": "1.8.0", "render_controllers": {"controller.render.sl_army": {
    "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"], "ignore_lighting": True,
    "part_visibility": [{"*": True}, {"weapon": f"{HAND} == ''"}, {"bow": f"{HAND} == '' || {HAND} == 'bow'"}, {"offweapon": "query.get_equipped_item_name('off_hand') == ''"}, {"slash": "variable.slash > 0.0"}],
    "is_hurt_color": {"r": "0.5", "g": "0.2", "b": "1.0", "a": "0.5"}}}}


# ------------------------------------------------------------------ preview
class _M:
    sin = staticmethod(lambda a: math.sin(math.radians(a))); cos = staticmethod(lambda a: math.cos(math.radians(a)))
    pow, abs, min, max = staticmethod(pow), staticmethod(abs), staticmethod(min), staticmethod(max)


def ev(x, env):
    return float(x) if not isinstance(x, str) else eval(re.sub(r"(query|variable)\.(\w+)", lambda m: f"env['{m[2]}']", x), {"math": _M, "env": env})


def sample(keys, t, env):
    if not isinstance(keys, dict): return [ev(x, env) for x in keys]
    ks = sorted((float(k), v) for k, v in keys.items())
    get = lambda v, w: v[w] if isinstance(v, dict) else v
    if t <= ks[0][0]: return get(ks[0][1], "pre") if isinstance(ks[0][1], dict) else ks[0][1]
    for (a, va), (b, vb) in zip(ks, ks[1:]):
        if t <= b: f = (t - a) / (b - a); return [p + (q - p) * f for p, q in zip(get(va, "post"), get(vb, "pre"))]
    return get(ks[-1][1], "post")


def pose(name, m, play, t=0, step=0, mv=0):
    """{bone: (rotation, position, scale)} for a list of animation names (without prefix)."""
    env = {**constants(name, m), "step": step, "mv": mv, "breath": 30, "life_time": .4, "calm": 1 if t == 0 else .2, "target_x_rotation": 0, "target_y_rotation": 0, "attack_time": 0}
    out, all_ = {}, animations()["animations"]
    for p in play:
        for b, ch in all_[A + p]["bones"].items():
            r, q, s = out.get(b, ((0, 0, 0), (0, 0, 0), (1, 1, 1)))
            if "rotation" in ch: r = tuple(a + b for a, b in zip(r, sample(ch["rotation"], t, env)))
            if "position" in ch: q = tuple(a + b for a, b in zip(q, sample(ch["position"], t, env)))
            if "scale" in ch: s = tuple(a * b for a, b in zip(s, sample(ch["scale"], t, env)))
            out[b] = (r, q, s)
    return out
