#!/usr/bin/env python3
"""Builds both packs into build/ and zips dist/Hollowtide.mcaddon.  Needs Pillow."""
import json
import os
import shutil
import sys
import uuid
import zipfile
from pathlib import Path

from armour import PIECES, SETS, SLOTS, sheets
from hulls import GLYPHS, HULLS, glyph
from icons import ICONS
from kit import render
from lang import BLOCKS, ITEMS, TEXT
from crew import CREW
from folk import CRAB, STALL, TRADERS
from seabed import BIOMES, GROUND, biome, client, features, fog
from models import BREAKER, CHARGES, DOORS, NODES, SINGLE

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get("HOLLOW_OUT", ROOT / "build"))
BP, RP = OUT / "Hollowtide_BP", OUT / "Hollowtide_RP"
VERSION, ENGINE, FMT = [0, 6, 0], [1, 26, 70], "1.26.70"
NS = uuid.UUID("6f0b1d6e-4c0f-4c53-9f3a-7a4a1f1d6c21")


def uid(name):
    return str(uuid.uuid5(NS, name))


def put(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    if isinstance(data, str):
        path.write_text(data, encoding="utf-8")
    elif hasattr(data, "save"):
        data.save(path)
    else:
        path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# ---------------------------------------------------------------- items
def digger(kind, speed):
    own = {"pick": ["node_shale", "node_bloom", "node_brine"], "hatchet": ["node_timber"]}[kind]
    tag = {"pick": "minecraft:is_pickaxe_item_destructible", "hatchet": "minecraft:is_axe_item_destructible"}[kind]
    return {"use_efficiency": True, "destroy_speeds": [{"block": f"hollow:{b}", "speed": speed} for b in own]
            + [{"block": {"tags": f"q.any_tag('{tag}')"}, "speed": speed}]}


TOOLS = {  # durability, dig speed, damage, vanilla tier
    "shale": (110, 3, 3, "stone_tier"), "iron": (320, 6, 5, "iron_tier"), "steel": (820, 9, 6, "diamond_tier"),
}


GUN_WEAR = {"rivet_pistol": 420, "deck_sweeper": 180, "winch_gun": 900, "lineman_rifle": 300, "gale_carbine": 1200}
FITTINGS = ("muffler", "spyglass_sight", "deep_drum")


def item(name):
    c = {"minecraft:icon": f"hollow_{name}", "minecraft:display_name": {"value": f"item.hollow.{name}"}, "minecraft:max_stack_size": 64}
    cat = "items"
    kind = name.split("_")
    if len(kind) == 2 and kind[0] in TOOLS:
        dur, speed, dmg, tier = TOOLS[kind[0]]
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 1, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": dur},
              "minecraft:damage": dmg + (kind[1] == "hatchet"), "minecraft:digger": digger(kind[1], speed),
              "minecraft:tags": {"tags": ["minecraft:is_tool", "minecraft:is_" + ("axe" if kind[1] == "hatchet" else "pickaxe"), "minecraft:" + tier]}}
    elif name in GUN_WEAR:
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 1, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": GUN_WEAR[name]},
              "minecraft:use_modifiers": {"use_duration": 3600, "movement_modifier": 0.75}, "minecraft:use_animation": "none"}
    elif name in FITTINGS:
        c["minecraft:max_stack_size"] = 1
    elif name in PIECES:
        cat = "equipment"
        _, slot, prot, dur = PIECES[name]
        c |= {"minecraft:max_stack_size": 1, "minecraft:durability": {"max_durability": dur},
              "minecraft:wearable": {"slot": SLOTS[slot][0], "protection": prot}}
    elif name == "gaff":
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 1, "minecraft:hand_equipped": True, "minecraft:durability": {"max_durability": 160}, "minecraft:damage": 6}
    elif name == "bandage":
        c |= {"minecraft:max_stack_size": 16, "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.4},
              "minecraft:use_animation": "bow", "minecraft:food": {"nutrition": 0, "saturation_modifier": 0, "can_always_eat": True},
              "hollow:dressing": {}}
    elif name == "rigging_mallet":
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 1, "minecraft:hand_equipped": True, "hollow:mallet": {}}
    elif name in ("limpet", "depth_charge"):
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 8 if name == "limpet" else 2, "hollow:charge": {}}
    elif name == "tar_pot":
        cat = "equipment"
        c |= {"minecraft:max_stack_size": 8, "minecraft:projectile": {"projectile_entity": "hollow:tar_pot", "minimum_critical_power": 1.5},
              "minecraft:throwable": {"do_swing_animation": True, "launch_power_scale": 1.0, "max_launch_power": 1.0},
              "minecraft:cooldown": {"category": "tar_pot", "duration": 1.0}}
    elif name.endswith("_door"):
        c |= {"minecraft:max_stack_size": 8, "hollow:hang": {}}
    elif name == "chart":
        c |= {"minecraft:max_stack_size": 1, "hollow:chart": {}}
    elif name == "harbour_seal":
        c["minecraft:max_stack_size"] = 16
    elif name in ("hardtack", "kelp_cake", "mud_eel"):
        c |= {"minecraft:max_stack_size": 16, "minecraft:use_modifiers": {"use_duration": 1.6, "movement_modifier": 0.4}, "minecraft:use_animation": "eat",
              "minecraft:food": {"nutrition": {"hardtack": 6, "kelp_cake": 4, "mud_eel": 2}[name], "saturation_modifier": .7 if name == "hardtack" else .4}}
    elif name == "signal_lock":
        c["minecraft:max_stack_size"] = 16
    elif name == "logbook":
        c |= {"minecraft:max_stack_size": 1, "hollow:logbook": {}}
    return {"format_version": FMT, "minecraft:item": {"description": {"identifier": f"hollow:{name}", "menu_category": {"category": cat}}, "components": c}}


# ---------------------------------------------------------------- blocks
def solid(b):
    """Collision went from origin/size to a list of min/max corners (0..16) in 1.26.70."""
    lo = [b["origin"][0] + 8, b["origin"][1], b["origin"][2] + 8]
    return [{"min": lo, "max": [lo[i] + b["size"][i] for i in range(3)]}]


def block(name, geo, secs, *, blast=3, box=None, extra=None, states=None, perms=None, traits=None, drop=False, cat="nature"):
    h = box or [14, 14, 14]
    b = {"origin": [-h[0] / 2, 0, -h[2] / 2], "size": h}
    desc = {"identifier": f"hollow:{name}", "menu_category": {"category": cat}}
    if states:
        desc["states"] = states
    if traits:
        desc["traits"] = traits
    comp = {"minecraft:display_name": f"tile.hollow.{name}", "minecraft:geometry": f"geometry.hollow.{geo}",
            "minecraft:material_instances": {"*": {"texture": f"hollow_{geo}", "render_method": "opaque"}},
            "minecraft:collision_box": solid(b), "minecraft:selection_box": b, "minecraft:light_dampening": 0,
            "minecraft:destructible_by_mining": {"base_time_to_destroy": secs}, "minecraft:destructible_by_explosion": {"explosion_resistance": blast}}
    if not drop:
        comp["minecraft:loot"] = "loot_tables/hollow/none.json"
    comp |= extra or {}
    out = {"description": desc, "components": comp}
    if perms:
        out["permutations"] = perms
    return {"format_version": FMT, "minecraft:block": out}


FACING = {"minecraft:placement_direction": {"enabled_states": ["minecraft:cardinal_direction"], "y_rotation_offset": 180}}
TURN = [{"condition": f"q.block_state('minecraft:cardinal_direction') == '{d}'", "components": {"minecraft:transformation": {"rotation": [0, a, 0]}}}
        for d, a in (("north", 0), ("west", 90), ("south", 180), ("east", 270))]


def blocks():
    for name in NODES:
        heights = [13, 11, 8, 6] if name != "node_brine" else [13, 9, 8, 6]
        perms = []
        for s in range(4):
            b = {"origin": [-7, 0, -6], "size": [14, heights[s], 12]}
            perms.append({"condition": f"q.block_state('hollow:wear') == {s}", "components": {
                "minecraft:geometry": f"geometry.hollow.{name}_{s}", "minecraft:selection_box": b, "minecraft:collision_box": solid(b),
                "minecraft:material_instances": {"*": {"texture": f"hollow_{name}_{s}", "render_method": "opaque"}}}})
        yield name, block(name, name + "_0", 1.8, states={"hollow:wear": [0, 1, 2, 3]}, perms=perms, extra={"hollow:slot": {}})
    for name in ("drum", "drum_tar"):
        yield name, block(name, name, 1.2, box=[12, 15, 12], extra={"hollow:slot": {}, "hollow:spill": {"table": name}})
    yield "locker", block("locker", "locker", 6, blast=20, box=[16, 13, 11], extra={"hollow:locker": {}}, traits=FACING, perms=TURN)
    box = block("strongbox", "strongbox", 6, box=[15, 13, 13], extra={"hollow:locker": {"seal": True}}, traits=FACING, perms=TURN)
    box["minecraft:block"]["components"] |= {"minecraft:destructible_by_mining": False, "minecraft:destructible_by_explosion": False, **FIXED}
    yield "strongbox", box
    for name, secs in (("salt_crust", .9), ("silt", .6), ("kelp_stalk", .15)):
        b = block(name, name, secs, box=[16, 16, 16], drop=name == "salt_crust", blast=1)
        c = b["minecraft:block"]["components"]
        c["minecraft:material_instances"] = {"*": {"texture": f"hollow_{name}", "render_method": "opaque"}}
        c["minecraft:geometry"] = "minecraft:geometry.full_block"
        c.pop("minecraft:light_dampening")
        if name == "kelp_stalk":
            c |= {"minecraft:geometry": "minecraft:geometry.cross", "minecraft:collision_box": False, "minecraft:light_dampening": 0,
                  "minecraft:material_instances": {"*": {"texture": "hollow_kelp_stalk", "render_method": "alpha_test", "face_dimming": False, "ambient_occlusion": 0.0}},
                  "minecraft:selection_box": {"origin": [-4, 0, -4], "size": [8, 16, 8]}}
        yield name, b
    for i in (1, 2, 3):
        n = f"bench_{i}"
        yield n, block(n, n, 3, blast=12, box=[16, 12, 16], extra={"hollow:bench": {"tier": i}}, traits=FACING, perms=TURN, drop=True, cat="equipment")


FIXED = {"minecraft:movable": {"movement_type": "immovable"}}


def building():
    def skin(tex):
        return {"*": {"texture": tex, "render_method": "opaque"}}

    def cracked(tier):
        return [{"condition": f"q.block_state('hollow:strain') == {s}", "components": {"minecraft:material_instances": skin(f"hollow_hull_{tier}_{s}")}} for s in range(4)]

    def firm(b):  # only the mallet, rot and charges take hull apart
        c = b["minecraft:block"]["components"]
        c["minecraft:destructible_by_explosion"] = False
        c |= FIXED
        return b

    for tier, secs in ((1, 4), (2, 9), (3, 15), (4, 22)):
        b = block(f"hull_{tier}", "x", secs, box=[16, 16, 16], states={"hollow:strain": [0, 1, 2, 3]}, perms=cracked(tier), extra={"hollow:hull": {}}, cat="construction")
        c = b["minecraft:block"]["components"]
        c |= {"minecraft:geometry": "minecraft:geometry.full_block", "minecraft:material_instances": skin(f"hollow_hull_{tier}_0"), "minecraft:light_dampening": 15}
        yield f"hull_{tier}", firm(b)
    b = block("hull_step", "hull_step", 4, box=[16, 16, 16], states={"hollow:strain": [0, 1, 2, 3]}, traits=FACING, perms=TURN, extra={"hollow:hull": {}}, cat="construction")
    b["minecraft:block"]["components"]["minecraft:collision_box"] = [{"min": [0, 0, 0], "max": [16, 8, 16]}, {"min": [0, 8, 8], "max": [16, 16, 16]}]
    yield "hull_step", firm(b)
    b = block("mooring_post", "mooring_post", 8, box=[14, 16, 14], extra={"hollow:mooring": {}}, cat="construction")
    yield "mooring_post", firm(b)
    yield "stall", firm(block("stall", "stall", 4, box=[16, 16, 14], extra={"hollow:stall": {}}, traits=FACING, perms=TURN, cat="construction"))
    for kind, secs in (("timber", 6), ("bulkhead", 16)):
        n, shut, ajar = f"door_{kind}", {"origin": [-8, 0, -2], "size": [16, 16, 4]}, {"origin": [-8, 0, -8], "size": [4, 16, 16]}
        perms = list(TURN)
        for up in (False, True):
            for op in (False, True):
                g = f"{n}_{'top' if up else 'low'}{'_open' if op else ''}"
                perms.append({"condition": f"q.block_state('hollow:upper') == {str(up).lower()} && q.block_state('hollow:open') == {str(op).lower()}", "components": {
                    "minecraft:geometry": f"geometry.hollow.{g}", "minecraft:material_instances": skin(f"hollow_{g}"),
                    "minecraft:selection_box": ajar if op else shut, "minecraft:collision_box": solid(ajar if op else shut)}})
        b = block(n, n + "_low", secs, box=[16, 16, 4], states={"hollow:upper": [False, True], "hollow:open": [False, True]}, traits=FACING, perms=perms, extra={"hollow:door": {}})
        b["minecraft:block"]["description"]["menu_category"] = {"category": "none"}
        yield n, firm(b)


# ---------------------------------------------------------------- the breaker
def breaker():
    server = {"format_version": "1.21.0", "minecraft:entity": {
        "description": {"identifier": "hollow:breaker", "is_spawnable": True, "is_summonable": True,
                        "properties": {"hollow:running": {"type": "bool", "default": False, "client_sync": True}}},
        "components": {
            "minecraft:type_family": {"family": ["hollow_machine", "inanimate"]},
            "minecraft:collision_box": {"width": 1.2, "height": 1.3},
            "minecraft:health": {"value": 20, "max": 20},
            "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
            "minecraft:knockback_resistance": {"value": 1.0},
            "minecraft:physics": {}, "minecraft:persistent": {}, "minecraft:fire_immune": {},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False},
            "minecraft:inventory": {"container_type": "minecart_chest", "inventory_size": 27, "can_be_siphoned_from": False}}}}
    client = {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "hollow:breaker", "materials": {"default": "entity_alphatest"},
        "textures": {"default": "textures/entity/hollow/breaker"}, "geometry": {"default": "geometry.hollow.breaker"},
        "render_controllers": ["controller.render.hollow.breaker"], "animations": {"run": "animation.hollow.breaker.run"},
        "scripts": {"animate": [{"run": "q.property('hollow:running')"}]},
        "spawn_egg": {"texture": "hollow_breaker_egg"}}}}
    shake = {str(round(i * .1, 1)): [0, .25 if i % 2 else 0, .2 if i % 4 < 2 else -.2] for i in range(8)}
    anim = {"format_version": "1.8.0", "animations": {"animation.hollow.breaker.run": {
        "loop": True, "animation_length": .8,
        "bones": {"drum": {"rotation": {"0.0": [0, 0, 0], "0.8": [360, 0, 0]}}, "shaker": {"position": {**shake, "0.8": [0, 0, 0]}}}}}}
    rc = {"format_version": "1.8.0", "render_controllers": {"controller.render.hollow.breaker": {
        "geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}}}
    put(BP / "entities/breaker.json", server)
    put(RP / "entity/breaker.entity.json", client)
    put(RP / "animations/breaker.animation.json", anim)
    put(RP / "render_controllers/breaker.render_controllers.json", rc)
    put(RP / "textures/entity/hollow/breaker.png", BREAKER.atlas)
    put(RP / "models/entity/breaker.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [BREAKER.geometry()]})


def charges():
    limpet, depth, pot = CHARGES
    turn = "q.property('hollow:side') == 2 ? 180 : q.property('hollow:side') == 4 ? 90 : q.property('hollow:side') == 5 ? -90 : 0"
    anims = {"animation.hollow.limpet.sit": {"loop": True, "bones": {
        "turn": {"rotation": [0, turn, 0]}, "tilt": {"rotation": ["q.property('hollow:side') > 1 ? 90 : 0", 0, 0]}}}}
    put(RP / "animations/charges.animation.json", {"format_version": "1.8.0", "animations": anims})
    for m in CHARGES:
        fused = m is not pot
        desc = {"identifier": f"hollow:{m.name}", "is_spawnable": False, "is_summonable": True}
        comp = {"minecraft:type_family": {"family": ["hollow_charge", "inanimate"] if fused else ["inanimate"]},
                "minecraft:collision_box": {"width": .6 if m is limpet else .8, "height": .6 if m is limpet else 1.1} if fused else {"width": .3, "height": .3}}
        if fused:
            comp |= {"minecraft:health": {"value": 20, "max": 20}, "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]},
                     "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:persistent": {}, "minecraft:fire_immune": {},
                     "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}}
        else:
            comp |= {"minecraft:physics": {}, "minecraft:projectile": {"power": 1.1, "gravity": .05, "angle_offset": -8.0, "inertia": .99,
                                                                       "on_hit": {"impact_damage": {"damage": 2, "destroy_on_hit": True}, "remove_on_hit": {}}}}
        if m is depth:
            comp["minecraft:physics"] = {}
        if m is limpet:
            desc["properties"] = {"hollow:side": {"type": "int", "range": [0, 5], "default": 0, "client_sync": True}}
        put(BP / f"entities/{m.name}.json", {"format_version": "1.21.0", "minecraft:entity": {"description": desc, "components": comp}})
        cd = {"identifier": f"hollow:{m.name}", "materials": {"default": "entity_alphatest"}, "textures": {"default": f"textures/entity/hollow/{m.name}"},
              "geometry": {"default": f"geometry.hollow.{m.name}"}, "render_controllers": ["controller.render.hollow.breaker"]}
        if m is limpet:
            cd |= {"animations": {"sit": "animation.hollow.limpet.sit"}, "scripts": {"animate": ["sit"]}}
        put(RP / f"entity/{m.name}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": cd}})
        put(RP / f"textures/entity/hollow/{m.name}.png", m.atlas)
        put(RP / f"models/entity/{m.name}.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [m.geometry()]})


def crew():
    foe = {"filters": {"all_of": [{"test": "is_family", "subject": "other", "value": "player"}]}, "max_dist": 32}
    kit = {  # health, speed, sight
        "deckhand": (34, .27, 20, {"minecraft:attack": {"damage": 6}, "minecraft:behavior.melee_attack": {"priority": 3, "speed_multiplier": 1.15, "track_target": True}}),
        "gunner": (28, .24, 30, {"minecraft:shooter": {"def": "hollow:slug"}, "minecraft:attack": {"damage": 3},
                                 "minecraft:behavior.ranged_attack": {"priority": 3, "attack_interval_min": 1.1, "attack_interval_max": 2.2, "attack_radius": 24, "speed_multiplier": 1.0}}),
        "bosun": (140, .23, 26, {"minecraft:attack": {"damage": 11}, "minecraft:shooter": {"def": "hollow:tar_pot"}, "minecraft:fire_immune": {}, "minecraft:scale": {"value": 1.22},
                                 "minecraft:knockback_resistance": {"value": .8},
                                 "minecraft:behavior.ranged_attack": {"priority": 3, "attack_interval_min": 5, "attack_interval_max": 8, "attack_radius": 16, "attack_radius_min": 7, "speed_multiplier": 1.0},
                                 "minecraft:behavior.melee_attack": {"priority": 4, "speed_multiplier": 1.2, "track_target": True}}),
    }
    legs = "math.cos(q.modified_distance_moved * 40) * 38 * math.min(1, q.modified_move_speed * 2)"
    swing = "(v.attack_time > 0 ? -math.sin(v.attack_time * 180) * 95 : 0)"
    look = {"head": {"rotation": ["q.target_x_rotation", "q.target_y_rotation", 0]}}

    def pose(right, left):
        return {"loop": True, "bones": look | {"rightLeg": {"rotation": [legs, 0, 0]}, "leftLeg": {"rotation": [f"-({legs})", 0, 0]},
                                               "rightArm": {"rotation": [right, 0, 0]}, "leftArm": {"rotation": [left, 0, 0]}}}
    put(RP / "animations/crew.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.hollow.crew.deckhand": pose(f"-18 - ({legs}) * 0.5 + {swing}", f"({legs}) * 0.7"),
        "animation.hollow.crew.gunner": pose("q.has_target ? -88 + q.target_x_rotation : -25", f"q.has_target ? -70 : ({legs}) * 0.7"),
        "animation.hollow.crew.bosun": pose(f"-12 - ({legs}) * 0.3 + {swing}", f"-10 + ({legs}) * 0.4")}})
    for m in CREW:
        hp, speed, sight, extra = kit[m.name]
        comp = {"minecraft:type_family": {"family": ["hollow_guard", "monster", "mob"]}, "minecraft:health": {"value": hp, "max": hp}, "minecraft:movement": {"value": speed},
                "minecraft:collision_box": {"width": .6, "height": 1.9}, "minecraft:movement.basic": {}, "minecraft:jump.static": {}, "minecraft:physics": {}, "minecraft:pushable": {},
                "minecraft:navigation.walk": {"can_path_over_water": True, "avoid_damage_blocks": True}, "minecraft:follow_range": {"value": 36}, "minecraft:persistent": {},
                "minecraft:breathable": {"breathes_water": True, "suffocate_time": 0, "total_supply": 15}, "minecraft:experience_reward": {"on_death": 5}, "minecraft:loot": {"table": "loot_tables/hollow/none.json"},
                "minecraft:behavior.hurt_by_target": {"priority": 1, "alert_same_type": True, "entity_types": [foe]},
                "minecraft:behavior.nearest_attackable_target": {"priority": 2, "within_radius": sight, "must_see": True, "must_see_forget_duration": 8, "reselect_targets": True, "entity_types": [foe]},
                "minecraft:behavior.random_stroll": {"priority": 7, "speed_multiplier": .7, "xz_dist": 5, "y_dist": 2, "interval": 160},
                "minecraft:behavior.look_at_player": {"priority": 8, "look_distance": 8}, "minecraft:behavior.random_look_around": {"priority": 9}} | extra
        put(BP / f"entities/{m.name}.json", {"format_version": "1.21.0", "minecraft:entity": {"description": {"identifier": f"hollow:{m.name}", "is_spawnable": False, "is_summonable": True}, "components": comp}})
        put(RP / f"entity/{m.name}.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
            "identifier": f"hollow:{m.name}", "materials": {"default": "entity_alphatest"}, "textures": {"default": f"textures/entity/hollow/{m.name}"},
            "geometry": {"default": f"geometry.hollow.{m.name}"}, "render_controllers": ["controller.render.hollow.breaker"],
            "animations": {"pose": f"animation.hollow.crew.{m.name}"}, "scripts": {"animate": ["pose"]}}}})
        put(RP / f"textures/entity/hollow/{m.name}.png", m.atlas)
        put(RP / f"models/entity/{m.name}.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [m.geometry()]})
    from kit import Model
    slug = Model("slug", 98, 16)
    slug.box((-.5, 0, -1.5), (1, 1, 3), "brass")
    put(BP / "entities/slug.json", {"format_version": "1.21.0", "minecraft:entity": {"description": {"identifier": "hollow:slug", "is_spawnable": False, "is_summonable": True}, "components": {
        "minecraft:type_family": {"family": ["inanimate"]}, "minecraft:collision_box": {"width": .2, "height": .2}, "minecraft:physics": {},
        "minecraft:projectile": {"power": 2.6, "gravity": .02, "inertia": 1, "uncertainty_base": 5, "uncertainty_multiplier": 1, "anchor": 1, "offset": [0, -.2, 0],
                                 "on_hit": {"impact_damage": {"damage": 5, "knockback": False, "destroy_on_hit": True}, "remove_on_hit": {}}}}}})
    put(RP / "entity/slug.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {"identifier": "hollow:slug", "materials": {"default": "entity_alphatest"},
        "textures": {"default": "textures/entity/hollow/slug"}, "geometry": {"default": "geometry.hollow.slug"}, "render_controllers": ["controller.render.hollow.breaker"]}}})
    put(RP / "textures/entity/hollow/slug.png", slug.atlas)
    put(RP / "models/entity/slug.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [slug.geometry()]})


def townsfolk():
    still = {"minecraft:health": {"value": 40, "max": 40}, "minecraft:physics": {}, "minecraft:persistent": {}, "minecraft:movement.basic": {}, "minecraft:navigation.walk": {}, "minecraft:jump.static": {}}
    put(BP / "entities/trader.json", {"format_version": "1.21.0", "minecraft:entity": {
        "description": {"identifier": "hollow:trader", "is_spawnable": False, "is_summonable": True, "properties": {"hollow:coat": {"type": "int", "range": [0, 3], "default": 0, "client_sync": True}}},
        "components": still | {"minecraft:type_family": {"family": ["hollow_folk", "npc"]}, "minecraft:collision_box": {"width": .6, "height": 1.9}, "minecraft:movement": {"value": 0},
            "minecraft:damage_sensor": {"triggers": [{"cause": "all", "deals_damage": "no"}]}, "minecraft:knockback_resistance": {"value": 1.0}, "minecraft:fire_immune": {},
            "minecraft:pushable": {"is_pushable": False, "is_pushable_by_piston": False}, "minecraft:interact": {"interactions": [{"interact_text": "hollow.act.trade", "swing": True}]},
            "minecraft:behavior.look_at_player": {"priority": 1, "look_distance": 8, "probability": 1.0}, "minecraft:behavior.random_look_around": {"priority": 2}}}})
    n = range(len(TRADERS))
    put(RP / "entity/trader.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "hollow:trader", "materials": {"default": "entity_alphatest"}, "textures": {f"t{i}": f"textures/entity/hollow/trader_{i}" for i in n},
        "geometry": {f"g{i}": f"geometry.hollow.trader_{i}" for i in n}, "render_controllers": ["controller.render.hollow.trader"],
        "animations": {"pose": "animation.hollow.trader.idle"}, "scripts": {"animate": ["pose"]}}}})
    put(RP / "render_controllers/trader.render_controllers.json", {"format_version": "1.8.0", "render_controllers": {"controller.render.hollow.trader": {
        "arrays": {"textures": {"Array.skins": [f"Texture.t{i}" for i in n]}, "geometries": {"Array.shapes": [f"Geometry.g{i}" for i in n]}},
        "geometry": "Array.shapes[q.property('hollow:coat')]", "materials": [{"*": "Material.default"}], "textures": ["Array.skins[q.property('hollow:coat')]"]}}})
    legs = {f"leg_{s}{i}": {"rotation": [0, f"math.sin(q.modified_distance_moved * 90 + {i * 120 + (180 if s == 'l' else 0)}) * 22 * math.min(1, q.modified_move_speed * 2)",
                                         f"math.max(0, math.cos(q.modified_distance_moved * 90 + {i * 120 + (180 if s == 'l' else 0)})) * {14 if s == 'r' else -14} * math.min(1, q.modified_move_speed * 2)"]} for s in "rl" for i in range(3)}
    put(RP / "animations/folk.animation.json", {"format_version": "1.8.0", "animations": {
        "animation.hollow.trader.idle": {"loop": True, "bones": {"head": {"rotation": ["q.target_x_rotation", "q.target_y_rotation", 0]}, "rightArm": {"rotation": ["-14 + math.sin(q.life_time * 60) * 3", 0, 2]}, "leftArm": {"rotation": ["-20 - math.sin(q.life_time * 50) * 3", 0, -2]}}},
        "animation.hollow.shorecrab.walk": {"loop": True, "bones": legs | {"shell": {"position": [0, "math.sin(q.life_time * 90) * 0.3", 0]},
            "claw_r": {"rotation": ["math.sin(q.life_time * 70) * 5", 0, 0]}, "claw_l": {"rotation": ["math.sin(q.life_time * 70 + 90) * 5", 0, 0]}}}}})
    put(BP / "entities/shorecrab.json", {"format_version": "1.21.0", "minecraft:entity": {"description": {"identifier": "hollow:shorecrab", "is_spawnable": True, "is_summonable": True}, "components": still | {
        "minecraft:health": {"value": 60, "max": 60}, "minecraft:type_family": {"family": ["hollow_folk", "hollow_mount"]}, "minecraft:collision_box": {"width": 1.4, "height": 1.3}, "minecraft:movement": {"value": .3},
        "minecraft:variable_max_auto_step": {"base_value": 1.1, "controlled_value": 1.1, "jump_prevented_value": 1.1}, "minecraft:breathable": {"breathes_water": True, "suffocate_time": 0, "total_supply": 15},
        "minecraft:knockback_resistance": {"value": .7}, "minecraft:input_ground_controlled": {}, "minecraft:behavior.player_ride_tamed": {}, "minecraft:is_tamed": {}, "minecraft:is_saddled": {}, "minecraft:pushable": {},
        "minecraft:damage_sensor": {"triggers": [{"cause": "fall", "deals_damage": "no"}]}, "minecraft:loot": {"table": "loot_tables/hollow/none.json"},
        "minecraft:healable": {"force_use": True, "items": [{"item": "hollow:kelp_cake", "heal_amount": 15}]},
        "minecraft:rideable": {"seat_count": 1, "family_types": ["player"], "interact_text": "hollow.act.ride", "seats": {"position": [0, 1.25, 0]}},
        "minecraft:leashable": {"soft_distance": 4, "hard_distance": 6, "max_distance": 10},
        "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": .4, "xz_dist": 4, "interval": 200}, "minecraft:behavior.random_look_around": {"priority": 7}}}})
    put(RP / "entity/shorecrab.entity.json", {"format_version": "1.10.0", "minecraft:client_entity": {"description": {
        "identifier": "hollow:shorecrab", "materials": {"default": "entity_alphatest"}, "textures": {"default": "textures/entity/hollow/shorecrab"}, "geometry": {"default": "geometry.hollow.shorecrab"},
        "render_controllers": ["controller.render.hollow.breaker"], "animations": {"walk": "animation.hollow.shorecrab.walk"}, "scripts": {"animate": ["walk"], "scale": "0.8"},
        "spawn_egg": {"base_color": "#d8662c", "overlay_color": "#e6b377"}}}})
    for m in [*TRADERS, CRAB]:
        put(RP / f"textures/entity/hollow/{m.name}.png", m.atlas)
        put(RP / f"models/entity/{m.name}.geo.json", {"format_version": "1.21.0", "minecraft:geometry": [m.geometry()]})


def seabed():
    for n in BIOMES:
        put(BP / f"biomes/{n}.json", biome(n))
        put(RP / f"biomes/{n}.client_biome.json", client(n))
        put(RP / f"fogs/{n}.json", fog(n))
    for folder, n, data in features():
        put(BP / f"{folder}/{n}.json", data)


def armour():
    for kind in SETS:
        for i, sheet in enumerate(sheets(kind), 1):
            put(RP / f"textures/models/armor/hollow_{kind}_{i}.png", sheet)
    for name, (kind, slot, _, _) in PIECES.items():
        _, sheet, geo, layer = SLOTS[slot]
        put(RP / f"attachables/{name}.json", {"format_version": "1.8.0", "minecraft:attachable": {"description": {
            "identifier": f"hollow:{name}", "materials": {"default": "armor", "enchanted": "armor_enchanted"},
            "textures": {"default": f"textures/models/armor/hollow_{kind}_{sheet + 1}", "enchanted": "textures/misc/enchanted_item_glint"},
            "geometry": {"default": f"geometry.humanoid.armor.{geo}"},
            "scripts": {"parent_setup": f"variable.{layer}_layer_visible = 0.0;"}, "render_controllers": ["controller.render.armor"]}}})


def particle(name, uv, size, life, extra=None, amount=1):
    comp = {"minecraft:emitter_rate_instant": {"num_particles": amount}, "minecraft:emitter_lifetime_once": {"active_time": 0.05},
            "minecraft:particle_initial_speed": 0,
            "minecraft:particle_lifetime_expression": {"max_lifetime": life},
            "minecraft:particle_appearance_billboard": {"size": [size, size], "facing_camera_mode": "rotate_xyz",
                                                        "uv": {"texture_width": 16, "texture_height": 16, "uv": uv, "uv_size": [8, 8]}}}
    put(RP / f"particles/{name}.json", {"format_version": "1.10.0", "particle_effect": {"description": {
        "identifier": f"hollow:{name}", "basic_render_parameters": {"material": "particles_alpha", "texture": "textures/particle/hollow"}},
        "components": comp | (extra or {"minecraft:emitter_shape_point": {}})}})


def effects():
    from PIL import Image
    from kit import RAMP
    im = Image.new("RGBA", (16, 16))
    flash = ["...4....", ".4.5.4..", "..454...", "3555553.", "..4554..", ".4.5..4.", "...3....", "........"]
    puff = ["..33....", ".3443...", "344443..", "3444543.", ".344443.", "..3443..", "...33...", "........"]
    spark = ["........", "........", "...4....", "..455...", "..554...", "...4....", "........", "........"]
    shard = ["........", ".44.....", ".343....", "..33..4.", ".....43.", "..4.....", ".33.....", "........"]
    for (ox, oy), rows, ramp in (((0, 0), flash, "signal"), ((8, 0), puff, "cloth"), ((0, 8), spark, "brass"), ((8, 8), shard, "shale")):
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ".":
                    im.putpixel((ox + x, oy + y), RAMP[ramp][int(ch)] + (255,))
    put(RP / "textures/particle/hollow.png", im)
    fall = {"minecraft:particle_initial_speed": "math.random(1, 3)", "minecraft:emitter_shape_sphere": {"radius": 0.05, "direction": "outwards"},
            "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, -9, 0]}}
    particle("muzzle", [0, 0], "0.16 * (1 - v.particle_age / v.particle_lifetime) + 0.05", 0.07)
    particle("tracer", [0, 8], 0.05, 0.08)
    glow = {"minecraft:emitter_shape_point": {}}
    particle("plan", [0, 8], 0.045, 0.32, glow | {"minecraft:particle_appearance_tinting": {"color": [0.55, 1.0, 0.8, 1.0]}})
    particle("plan_bad", [0, 8], 0.045, 0.32, glow | {"minecraft:particle_appearance_tinting": {"color": [1.0, 0.3, 0.2, 1.0]}})
    particle("fume", [8, 0], "0.5 + v.particle_random_1 * 0.6", "math.random(1.5, 3)", {"minecraft:emitter_shape_point": {}, "minecraft:particle_initial_speed": "math.random(0.1, 0.4)",
             "minecraft:particle_motion_dynamic": {"linear_acceleration": [0, .15, 0]}, "minecraft:particle_appearance_tinting": {"color": [.78, .86, .35, .45]}})
    particle("chip", [8, 8], 0.09, "math.random(0.25, 0.5)", fall, 5)


def sounds():
    shutil.copytree(ROOT / "assets/sounds", RP / "sounds/hollow")
    far = {"pistol": 56, "sweeper": 72, "winch": 56, "rifle": 110, "blast_small": 160, "blast_big": 256, "beep": 24, "carbine": 80}
    defs = {(f"hollow.{f.stem.replace('_', '.')}" if f.stem.startswith("blast") else f"hollow.gun.{f.stem}"): {"category": "player", "min_distance": far.get(f.stem, 16) / 8, "max_distance": far.get(f.stem, 16),
                                     "sounds": [{"name": f"sounds/hollow/{f.stem}"}]} for f in sorted((ROOT / "assets/sounds").glob("*.ogg"))}
    put(RP / "sounds/sound_definitions.json", {"format_version": "1.20.20", "sound_definitions": defs})


def manifests(test):
    api, ui = ("2.13.0-beta", "2.5.0-beta") if test else ("2.12.0", "2.4.0")
    head = lambda n, d: {"name": n, "description": d, "uuid": uid(n), "version": VERSION, "min_engine_version": ENGINE}
    deps = [{"module_name": "@minecraft/server", "version": api}, {"module_name": "@minecraft/server-ui", "version": ui}]
    if test:
        deps.append({"module_name": "@minecraft/server-gametest", "version": "1.0.0-beta"})
    b, r = head("Hollowtide", "The sea left. It didn't take its wrecks."), head("Hollowtide Resources", "Models, textures and text for Hollowtide.")
    put(BP / "manifest.json", {"format_version": 2, "header": b, "modules": [
        {"type": "data", "uuid": uid("bp-data"), "version": VERSION},
        {"type": "script", "language": "javascript", "uuid": uid("bp-script"), "entry": "scripts/" + ("test.js" if test else "main.js"), "version": VERSION}],
        "dependencies": [{"uuid": r["uuid"], "version": VERSION}] + deps, "metadata": {"product_type": "addon"}})
    put(RP / "manifest.json", {"format_version": 2, "header": r, "modules": [{"type": "resources", "uuid": uid("rp"), "version": VERSION}],
                               "metadata": {"product_type": "addon"}})


def main(test=False):
    shutil.rmtree(OUT, ignore_errors=True)
    manifests(test)
    shutil.copytree(ROOT / "src/scripts", BP / "scripts")
    if test:
        shutil.copy(ROOT / f"tests/{os.environ.get('SUITE', 'core')}.js", BP / "scripts/test.js")
    terrain, items_tex, block_sounds = {}, {}, {}
    for name in ITEMS:
        put(BP / f"items/{name}.json", item(name))
        put(RP / f"textures/items/hollow/{name}.png", ICONS[name])
        items_tex[f"hollow_{name}"] = {"textures": f"textures/items/hollow/{name}"}
    for name, data in [*blocks(), *building()]:
        put(BP / f"blocks/{name}.json", data)
        block_sounds[f"hollow:{name}"] = {"sound": {"node_brine": "amethyst_block", "drum": "copper", "drum_tar": "copper", "locker": "metal", "strongbox": "metal", "salt_crust": "calcite", "silt": "mud", "kelp_stalk": "grass", "bench_3": "metal", "hull_2": "stone", "hull_3": "metal", "hull_4": "copper",
                                                      "door_bulkhead": "metal", "mooring_post": "wood"}.get(
            name, "stone" if name in ("node_shale", "node_bloom") else "wood")}
    geos = []
    for m in [x for v in NODES.values() for x in v] + list(SINGLE.values()) + DOORS + [STALL]:
        put(RP / f"textures/blocks/hollow/{m.name}.png", m.atlas)
        terrain[f"hollow_{m.name}"] = {"textures": f"textures/blocks/hollow/{m.name}"}
        geos.append(m.geometry())
        if m.name.startswith(("bench", "mooring", "stall")):
            put(RP / f"textures/ui/hollow/{m.name}.png", render([m], 2.7, (80, 80), mid=11))
    for (tier, s), im in HULLS.items():
        put(RP / f"textures/blocks/hollow/hull_{tier}_{s}.png", im)
        terrain[f"hollow_hull_{tier}_{s}"] = {"textures": f"textures/blocks/hollow/hull_{tier}_{s}"}
    for n, im in GROUND.items():
        put(RP / f"textures/blocks/hollow/{n}.png", im)
        terrain[f"hollow_{n}"] = {"textures": f"textures/blocks/hollow/{n}"}
    for g in GLYPHS:
        put(RP / f"textures/ui/hollow/build_{g}.png", glyph(g))
    put(RP / "models/blocks/hollow.geo.json", {"format_version": "1.21.0", "minecraft:geometry": geos})
    put(RP / "textures/items/hollow/breaker_egg.png", render([BREAKER], .9, (24, 24)).resize((16, 16), 0))
    items_tex["hollow_breaker_egg"] = {"textures": "textures/items/hollow/breaker_egg"}
    breaker()
    armour()
    charges()
    crew()
    townsfolk()
    seabed()
    effects()
    sounds()
    put(RP / "textures/terrain_texture.json", {"resource_pack_name": "hollow", "texture_name": "atlas.terrain", "padding": 8, "num_mip_levels": 4, "texture_data": terrain})
    put(RP / "textures/item_texture.json", {"resource_pack_name": "hollow", "texture_name": "atlas.items", "texture_data": items_tex})
    put(RP / "blocks.json", {"format_version": [1, 1, 0], **block_sounds})
    put(BP / "loot_tables/hollow/none.json", {"pools": []})
    put(BP / "recipes/bar.json", {"format_version": "1.20.10", "minecraft:recipe_furnace": {
        "description": {"identifier": "hollow:bar"}, "tags": ["furnace", "blast_furnace"], "input": "hollow:bloom", "output": "hollow:bar"}})
    put(BP / "recipes/logbook.json", {"format_version": "1.20.10", "minecraft:recipe_shapeless": {
        "description": {"identifier": "hollow:logbook"}, "tags": ["crafting_table"], "ingredients": [{"item": "hollow:timber"}, {"item": "hollow:fibre"}],
        "unlock": [{"item": "hollow:timber"}], "result": {"item": "hollow:logbook"}}})
    for i, code in enumerate(("en_US", "ar_SA")):
        lines = [f"item.hollow.{k}={v[i]}" for k, v in ITEMS.items()] + [f"tile.hollow.{k}={v[i]}" for k, v in BLOCKS.items()] + [f"{k}={v[i]}" for k, v in TEXT.items()]
        put(RP / f"texts/{code}.lang", "\n".join(lines) + "\n")
    put(RP / "texts/languages.json", ["en_US", "ar_SA"])
    put(RP / "texts/language_names.json", [["en_US", "English (US)"], ["ar_SA", "العربية"]])
    icon = render([BREAKER], 7.5, (256, 256))
    from PIL import Image
    back = Image.new("RGBA", icon.size)
    for y in range(256):
        for x in range(256):
            back.putpixel((x, y), (201 - y // 3, 186 - y // 3, 158 - y // 4, 255) if y < 176 else (96, 88, 78, 255))
    back.alpha_composite(icon)
    for p in (BP, RP):
        put(p / "pack_icon.png", back)
    if test or os.environ.get("NO_DIST"):
        return
    (ROOT / "dist").mkdir(exist_ok=True)
    with zipfile.ZipFile(ROOT / "dist/Hollowtide.mcaddon", "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(OUT.rglob("*")):
            if f.is_file():
                z.write(f, f.relative_to(OUT))


if __name__ == "__main__":
    main("--test" in sys.argv)
