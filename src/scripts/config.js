// Balance knobs. Everything a server owner may want to touch lives here.
export const MAP = {
  half: 1600,        // blocks from world spawn to the edge (3200 x 3200 map)
  warn: 40,          // how early the brine storm is announced
  burn: 1,           // damage per pulse just past the edge
  burnPer: 24,       // +1 damage for every N blocks further out
};

export const SCATTER = {
  cell: 32,
  reach: 72,         // slots are filled inside this distance
  clear: 14,         // never pop something in right next to a player
  driftChance: 0.24, // cells that are a line of washed-up drums instead of nodes
  nodeRespawn: 15 * 60,
  drumRespawn: 9 * 60,
};

export const WRECK = {
  grid: 288,
  buildAt: 150,
  first: 96,         // the first hull is always a short walk from spawn
  lockerRespawn: 20 * 60,
  drumRespawn: 9 * 60,
};

export const CHIP = {
  comboWindow: 60,   // ticks between hits to keep the rhythm
  comboStep: 0.15,
  comboMax: 3,
};

export const CLAIM = {
  radius: 20,        // blocks each way from the post
  down: 10,
  up: 30,
  perPlayer: 3,
  grace: 24 * 3600,  // a fresh post holds this long for free
  maxDays: 7,
  minWeight: 60,
  // per hull block per day, by tier
  dues: [
    { "hollow:timber": 1 / 8 },
    { "hollow:shale": 1 / 7 },
    { "hollow:bar": 1 / 16 },
    { "hollow:bar": 1 / 14, "hollow:plate": 1 / 60 },
  ],
};

export const HULL = {
  // cost of one block; the first is for building, the rest for upgrading into that tier
  cost: [
    { "hollow:timber": 1 },
    { "hollow:shale": 1.5 },
    { "hollow:bar": 0.75 },
    { "hollow:bar": 1, "hollow:plate": 0.2 },
  ],
  rot: [0.04, 0.025, 0.018, 0.012], // chance per random tick once nobody pays
  piling: 6,         // how far a floor may stand above the ground
  wreckGap: 30,
};

export const RAID = {
  // Four strains break a block, and strain = power / toughness.
  tough: [1, 2, 4, 8],
  door: { timber: 1, bulkhead: 3 },
  post: 2,
  offline: 0.6,      // how much of a blast gets through while none of the crew is on
  siege: 30,         // seconds after a hit before the mallet can mend or upgrade
  wreckGap: 34,      // wrecks belong to everyone
  // fuse in ticks, pry = knocks to take it off again
  charges: {
    limpet: { name: "limpet", power: 4, radius: 2.3, harm: 22, fuse: 160, pry: 3, sound: "hollow.blast.small", loud: 4 },
    depth_charge: { name: "depth_charge", power: 18, radius: 4.2, harm: 40, fuse: 280, pry: 6, sound: "hollow.blast.big", loud: 6 },
  },
  fire: { seconds: 7, radius: 2, power: 0.5 },
};

export const SITE = {
  grid: 512,
  tries: 7,
  slope: 9,          // ground this level is taken at once
  steep: 20,         // otherwise the best of the tries, up to this
  buildAt: 40,
  tendAt: 90,
  leash: 26,
  purge: 14,         // guards and monsters are turned away this far outside a town
  respawn: { locker: 25 * 60, strongbox: 45 * 60, drum: 9 * 60, drum_tar: 9 * 60, guard: 15 * 60 },
};

export const FUMES = {
  gain: 4, fade: 3, rinse: 12, hurtAt: 60, // per second, out of 100
  diver: [0.5, 0.2, 0.15, 0.1],
  oilskin: [0.15, 0.12, 0.1, 0.08],
};

/** What stands in each 512-block square, west to east, north to south. The middle one is where people arrive. */
export const CHARTER = [
  ["drydock", "cistern", "fair", "lighthouse", "brineworks"],
  ["lighthouse", "den", "lighthouse", "cistern", "drydock"],
  ["cistern", "brineworks", undefined, "lighthouse", "cistern"],
  ["brineworks", "pens", "drydock", "quay", "lighthouse"],
  ["lighthouse", "drydock", "cistern", "brineworks", "drydock"],
];

export const TRADE = {
  refill: 1800,                       // seconds until every shelf is full again
  fair: { every: 7200, open: 1800 },  // the Lantern Fair keeps its own hours
  tinker: 1200,                       // how long the Tinker stays at one cistern
  gullFee: 12,
  stalls: 3, offers: 8, hold: 2000,   // stalls per player, offers per stall, most of one thing in a stall
};
