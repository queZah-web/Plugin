# Hollowtide

A survival add-on for Minecraft Bedrock **1.26.70+**. The sea withdrew and left its wrecks behind; you live off taking them apart.
Uses stable script APIs only, so no experiments need to be switched on.

**Install:** open `dist/Hollowtide.mcaddon`, then enable the behavior and resource packs on a new world.

## In 0.3
- Rigging mallet: floors, walls, doorways, firing ports and stairs that snap to a lattice, with an outline of what you are about to build
- Four hull tiers, visible cracks, repair and demolition
- Mooring post: claims 41 blocks across, costs daily upkeep that follows the size of the base; unpaid hulls rot
- Timber and bulkhead doors, and signal locks whose code is four flags
- Stairs climb a full storey without jumping

Until breaching charges arrive in the next stage, a base whose post is paid cannot be broken into.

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
4. Breaching charges and raiding
5. Bigger landmarks, guards, radiation-like hazard zones, the custom seabed map
6. Cold, thirst, power, traders and timed events

## Working on it
`python3 tools/build.py` (needs Pillow) writes the packs to `build/` and the add-on to `dist/`.
Balance lives in `src/scripts/config.js` and `src/scripts/data.js`, text in `tools/lang.py`, art in `tools/models.py`, `tools/icons.py` and `tools/armour.py`, sounds in `tools/sounds.py` (needs ffmpeg, output is kept in `assets/sounds`).

`tests/run.sh <bedrock-server-dir> [seed]` plays through the systems with a simulated player on a real dedicated server; pick a part with `SUITE=core|world|arms|base`; add `--release` to check that the shipped packs load clean.
