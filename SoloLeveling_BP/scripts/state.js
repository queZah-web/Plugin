// Small shared runtime state (no imports, so any module can use it).

/** playerId -> tick until which Monarch's Domain boosts their shadows. */
export const domainUntil = new Map();
/** playerId -> tick until which Stealth is active (next hit is a sneak attack). */
export const stealthUntil = new Map();
/** Tests (location, dimension id) => true for places nobody may break: dungeons, arenas... */
export const protectedZones = [];
export const isProtected = (loc, dimId) => protectedZones.some((test) => test(loc, dimId));
