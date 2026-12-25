"""What the sea floor is made of: ground faces, dry kelp and the four biomes laid over the vanilla terrain."""
import random
from PIL import Image
from kit import RAMP


def field(seed, step):
    """Value noise that wraps at 16, so the ground has no seams."""
    rnd, n = random.Random(seed), 16 // step
    g = [[rnd.random() for _ in range(n)] for _ in range(n)]

    def at(x, y):
        i, j, a, b = x // step, y // step, x % step / step, y % step / step
        return (g[j][i] * (1 - a) + g[j][(i + 1) % n] * a) * (1 - b) + (g[(j + 1) % n][i] * (1 - a) + g[(j + 1) % n][(i + 1) % n] * a) * b
    return at


def ground(ramp, seed, cracks=()):
    a, b, im = field(seed, 4), field(seed + 1, 2), Image.new("RGBA", (16, 16))
    for y in range(16):
        for x in range(16):
            v = 3 + (a(x, y) - .5) * 1.8 + (b(x, y) - .5) * 1.5
            if (x, y) in cracks:
                v -= 1.6
            elif (x, (y - 1) % 16) in cracks:
                v += .8
            im.putpixel((x, y), RAMP[ramp][max(0, min(5, round(v)))] + (255,))
    return im


# polygon seams of a dried pan, closed over the edges
SEAMS = {(0, 5), (1, 5), (2, 4), (3, 4), (4, 3), (5, 3), (6, 4), (7, 5), (8, 5), (9, 4), (10, 4), (11, 3), (12, 3), (13, 4), (14, 5), (15, 5), (4, 2), (4, 1), (5, 0), (5, 15), (5, 14),
         (6, 13), (7, 12), (8, 12), (9, 13), (10, 13), (11, 14), (12, 14), (13, 13), (14, 12), (15, 12), (0, 12), (1, 13), (2, 13), (3, 14), (4, 14), (8, 6), (8, 7), (7, 8), (7, 9), (7, 10), (7, 11), (11, 2), (11, 1), (11, 0), (11, 15)}


def kelp():
    im = Image.new("RGBA", (16, 16))
    for y in range(16):
        c = 7 + (1 if y % 8 in (2, 3, 4) else 0)
        for x, v in ((c, 3), (c + 1, 1)):
            im.putpixel((x, y), RAMP["rope"][v] + (255,))
    for y, s, n in ((1, 1, 5), (5, -1, 5), (9, 1, 4), (13, -1, 6)):
        for i in range(n):
            x = (9 if s > 0 else 6) + s * i
            for k in range(1 if i in (0, n - 1) else 2):
                im.putpixel((x, (y + i // 2 + k) % 16), RAMP["bark" if k else "rope"][4 - k - (i > 3)] + (255,))
    return im


GROUND = {"salt_crust": ground("brine", 41, SEAMS), "silt": ground("bark", 57), "kelp_stalk": kelp()}

OPEN = "plains sunflower_plains desert desert_hills desert_mutated savanna savanna_mutated savanna_plateau savanna_plateau_mutated ice_plains ice_plains_spikes mushroom_island mushroom_island_shore meadow"
GROWN = ("forest forest_hills birch_forest birch_forest_hills birch_forest_mutated birch_forest_hills_mutated flower_forest roofed_forest roofed_forest_mutated jungle jungle_hills jungle_mutated "
         "jungle_edge jungle_edge_mutated bamboo_jungle bamboo_jungle_hills taiga taiga_hills taiga_mutated cold_taiga cold_taiga_hills cold_taiga_mutated mega_taiga mega_taiga_hills "
         "redwood_taiga_mutated redwood_taiga_hills_mutated swampland swampland_mutated mangrove_swamp cherry_grove pale_garden grove")
HIGH = ("extreme_hills extreme_hills_edge extreme_hills_mutated extreme_hills_plus_trees extreme_hills_plus_trees_mutated ice_mountains mesa mesa_bryce mesa_plateau mesa_plateau_mutated mesa_plateau_stone "
        "mesa_plateau_stone_mutated stone_beach jagged_peaks frozen_peaks stony_peaks snowy_slopes")
DEEP = ("ocean deep_ocean lukewarm_ocean deep_lukewarm_ocean warm_ocean deep_warm_ocean cold_ocean deep_cold_ocean frozen_ocean deep_frozen_ocean legacy_frozen_ocean river frozen_river beach cold_beach")
BIOMES = {  # name: (replaces, top, below, noise, sky, fog, fog start/end)
    "salt_flats": (OPEN, "hollow:salt_crust", "minecraft:calcite", "lowlands", "#a9bcc4", "#d9d6cb", (.55, 1.0)),
    "kelp_stand": (GROWN, "hollow:silt", "minecraft:packed_mud", "lowlands", "#93a6a4", "#a9a88f", (.35, .9)),
    "dead_reef": (HIGH, "minecraft:tuff", "minecraft:tuff", "extreme", "#9db4c0", "#c2c4bf", (.6, 1.0)),
    "drained_deep": (DEEP, "hollow:silt", "minecraft:mud", "ocean", "#7f979f", "#8b9794", (.3, .85)),
}


def biome(name):
    old, top, mid, noise, *_ = BIOMES[name]
    return {"format_version": "1.21.110", "minecraft:biome": {"description": {"identifier": f"hollow:{name}"}, "components": {
        "minecraft:climate": {"downfall": 0, "snow_accumulation": [0, 0], "temperature": 1.2},
        "minecraft:overworld_height": {"noise_type": noise},
        "minecraft:surface_builder": {"builder": {"type": "minecraft:overworld", "sea_floor_depth": 7, "sea_floor_material": "hollow:silt" if name == "drained_deep" else top,
                                                  "foundation_material": "minecraft:stone", "mid_material": mid, "top_material": top, "sea_material": "minecraft:air"}},
        "minecraft:replace_biomes": {"replacements": [{"dimension": "minecraft:overworld", "targets": [f"minecraft:{b}" for b in old.split()], "amount": 1.0, "noise_frequency_scale": 1.0}]},
        "minecraft:tags": {"tags": ["overworld", "monster", f"hollow_{name}"]}}}}


def client(name):
    *_, sky, fog, _ = BIOMES[name]
    return {"format_version": "1.21.80", "minecraft:client_biome": {"description": {"identifier": f"hollow:{name}"}, "components": {
        "minecraft:sky_color": {"sky_color": sky}, "minecraft:fog_appearance": {"fog_identifier": f"hollow:fog_{name}"},
        "minecraft:water_appearance": {"surface_color": "#6f8f86"}}}}


def fog(name):
    *_, colour, (a, b) = BIOMES[name]
    return {"format_version": "1.16.100", "minecraft:fog_settings": {"description": {"identifier": f"hollow:fog_{name}"}, "distance": {
        "air": {"fog_start": a, "fog_end": b, "fog_color": colour, "render_distance_type": "render"}}}}


def features():
    """Yields (folder, name, json). A column is a scatter that only walks upwards."""
    F = "1.13.0"
    below = ["hollow:silt", "hollow:salt_crust", "minecraft:tuff", "minecraft:mud", "minecraft:packed_mud"]

    def one(name, block, stack=None, states=None):
        yield "features", name, {"format_version": F, "minecraft:single_block_feature": {"description": {"identifier": f"hollow:{name}"}, "places_block": {"name": block, "states": states} if states else block,
            "enforce_survivability_rules": False, "enforce_placement_rules": False, "may_attach_to": {"bottom": below + (stack or []), "min_sides_must_attach": 1}, "may_replace": ["minecraft:air"]}}

    def column(name, of, n):
        yield "features", name, {"format_version": F, "minecraft:scatter_feature": {"description": {"identifier": f"hollow:{name}"}, "places_feature": f"hollow:{of}", "iterations": n, "coordinate_eval_order": "xzy",
            "x": 0, "z": 0, "y": {"distribution": "fixed_grid", "extent": [0, n - 1]}}}

    def choice(name, *opts):
        yield "features", name, {"format_version": F, "minecraft:weighted_random_feature": {"description": {"identifier": f"hollow:{name}"}, "features": [[f"hollow:{o}", w] for o, w in opts]}}

    def rule(name, of, tags, n, chance=None):
        span = {"distribution": "uniform", "extent": [0, 16]}
        d = {"iterations": n, "coordinate_eval_order": "xzy", "x": span, "z": span, "y": "query.heightmap(variable.worldx, variable.worldz)"}
        if chance:
            d["scatter_chance"] = {"numerator": chance[0], "denominator": chance[1]}
        test = [{"test": "has_biome_tag", "operator": "==", "value": f"hollow_{t}"} for t in tags]
        yield "feature_rules", name, {"format_version": F, "minecraft:feature_rules": {"description": {"identifier": f"hollow:{name}", "places_feature": f"hollow:{of}"},
            "conditions": {"placement_pass": "surface_pass", "minecraft:biome_filter": [{"any_of": test}]}, "distribution": d}}

    yield from one("kelp_piece", "hollow:kelp_stalk", ["hollow:kelp_stalk"])
    for n in (2, 4, 7, 10):
        yield from column(f"kelp_{n}", "kelp_piece", n)
    yield from choice("kelp_any", ("kelp_2", 3), ("kelp_4", 4), ("kelp_7", 4), ("kelp_10", 1))
    yield from rule("kelp_thick", "kelp_any", ["kelp_stand"], 34)
    yield from rule("kelp_thin", "kelp_any", ["drained_deep"], 5)
    yield from one("rib_piece", "minecraft:bone_block", ["minecraft:bone_block"])
    for n in (2, 5):
        yield from column(f"rib_{n}", "rib_piece", n)
    yield from choice("rib_any", ("rib_2", 3), ("rib_5", 1))
    yield from rule("ribs", "rib_any", ["drained_deep", "salt_flats"], 2, (1, 9))
    kinds = ("tube", "brain", "bubble", "fire", "horn")
    for k in kinds:
        yield from one(f"coral_{k}", f"minecraft:dead_{k}_coral_block", [f"minecraft:dead_{c}_coral_block" for c in kinds])
    yield from choice("coral_piece", *[(f"coral_{k}", 1) for k in kinds])
    for n in (3, 5):
        yield from column(f"coral_col_{n}", "coral_piece", n)
    yield from choice("coral_any", ("coral_piece", 5), ("coral_col_3", 3), ("coral_col_5", 1))
    yield "features", "coral_clump", {"format_version": F, "minecraft:scatter_feature": {"description": {"identifier": "hollow:coral_clump"}, "places_feature": "hollow:coral_any", "iterations": 11, "coordinate_eval_order": "xzy",
        "x": {"distribution": "triangle", "extent": [-3, 3]}, "z": {"distribution": "triangle", "extent": [-3, 3]}, "y": "query.heightmap(variable.worldx, variable.worldz) - variable.worldy"}}
    yield from rule("reef", "coral_clump", ["dead_reef"], 1, (2, 3))
    yield from rule("reef_thin", "coral_clump", ["drained_deep", "salt_flats"], 1, (1, 12))
