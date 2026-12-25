# Hollowtide

A survival add-on for Minecraft Bedrock **1.26.70+**. The sea withdrew and left its wrecks behind; you live off taking them apart.
Uses stable script APIs only, so no experiments need to be switched on.

**Install:** open `dist/Hollowtide.mcaddon`, then enable the behavior and resource packs on a new world.

## The ready-made world
`dist/Hollowtide-Seabed.mcworld`: 3200 x 3200, every landmark, town and wreck already standing, joined by lantern-lit gravel roads. The packs are inside it. `dist/seabed-map.png` is drawn from the builder's log.

## In 0.6
- Five kinds of safe ground: Lantern Quay (eight booths), the Keel (black market under an upturned hull), the Crab Pens, the Rain Cisterns and the Lantern Fair, which opens for half an hour every two hours
- 24 shops with limited shelves that refill every half hour; brass buys most things, harbour seals the rest. The Tinker moves between cisterns every 20 minutes
- No player damage, gunfire, fires or guards in town
- Market stalls players run themselves, and the gull post that buys from any of them at a distance for 12 brass
- Rideable shorecrabs; mud eels in the silt, and people who buy them
- Every square of the map has its place (`CHARTER` in `config.js`)

## In 0.5
- The seabed: the ocean is drained and four biomes replace the vanilla land - salt flats, dry kelp stands, dead reefs and the drained deep. Needs a **new world**; no experiments
- Three landmarks, one of each around spawn: the Stranded Light (climb it), the Drydock and the Brine Works. They are raised once and restocked; nobody can dig, build or claim there
- The brined crew: deckhands, gunners and the Bosun, who carries the harbour seal that opens a strongbox
- Fumes at the Brine Works build up; diver's gear keeps out 95%, water rinses them off
- Seabed chart: direction and distance to what is near
- Hardtack and kelp cakes, since nothing grows out here

## In 0.4
- Tar pots burn timber, limpet charges stick to walls and doors, depth charges open iron
- A ticking charge can be knocked loose, or set off early with a bullet
- Solid cover halves a blast, so layers matter; ordinary Minecraft blocks can be breached too
- The mooring post rings when hit, keeps a watch log, blocks repairs for 30 seconds, and can be destroyed
- A base whose whole crew is away takes 60% damage (`RAID.offline`)

| Limpets to break the block they sit on | Timber | Shale | Iron | Armoured |
|---|---|---|---|---|
| crew online | 1 | 2 | 4 | about 8 |

## In 0.3
- Rigging mallet: floors, walls, doorways, firing ports and stairs that snap to a lattice, with an outline of what you are about to build
- Four hull tiers, visible cracks, repair and demolition
- Mooring post: claims 41 blocks across, costs daily upkeep that follows the size of the base; unpaid hulls rot
- Timber and bulkhead doors, and signal locks whose code is four flags
- Stairs climb a full storey without jumping

## In 0.2
- Five salvage-built guns with spread, damage falloff, headshots, camera kick and their own synthesised sounds
- Three fittings (two mounts per gun), each with a trade-off
- Oilskin and diver armour sets
- Drums can be shot open

Hold use to fire, hit to reload, sneak to steady the aim (and look through a Spyglass Sight).

## In 0.1
- Outcrops, brine clusters and driftwood that wear down as you hit them; steady rhythm pays more
- Drums and crew lockers in fixed, seeded places that refill after a while
- Stranded hulls to explore, each broken differently, with a working Hull Breaker inside
- Logbook crafting, three benches, a work queue, and plans that must be studied
- 3200 x 3200 map closed off by a brine storm

## Commands (operators)
| | |
|---|---|
| `/hollow:edge [size]` | show or set the map size (400 - 20000) |
| `/hollow:wreck` | coordinates of the nearest wreck |

## Roadmap
1. **Gather, craft, salvage** - done
2. **Firearms, ammunition, armour, fittings** - done
3. **Building pieces with upgrade tiers, locks, a mooring post with upkeep, doors** - done
4. **Breaching charges and raiding** - done
5. **Landmarks, guards, fumes and the seabed map** - done
6. **Towns, trade, stalls, the Lantern Fair and the ready-made world** - done
7. Cold, thirst and power

## Working on it
`python3 tools/build.py` (needs Pillow) writes the packs to `build/` and the add-on to `dist/`.
Balance lives in `src/scripts/config.js` and `src/scripts/data.js`, text in `tools/lang.py`, art in `tools/models.py`, `tools/icons.py` and `tools/armour.py`, sounds in `tools/sounds.py` (needs ffmpeg, output is kept in `assets/sounds`).

`tests/run.sh <bedrock-server-dir> [seed]` plays through the systems with a simulated player on a real dedicated server; pick a part with `SUITE=core|world|arms|base|raid|sites|crew|trade`; add `--release` to check that the shipped packs load clean.

`tools/world/make.sh <bedrock-server-dir> <seed>` builds the ready-made world on a dedicated server (about 20 minutes; `--probe` only sites the landmarks), `tools/world/map.py` draws its map.
