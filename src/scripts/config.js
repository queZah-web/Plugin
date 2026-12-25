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
