// Weapon balance lives here. Angles are in radians (0.01 is about half a degree), distances in metres.
//   damage    per bullet, or per pellet for the shotgun
//   falloff   full damage up to "from", dropping to "least" (a share of full damage) at "to"
//   aim       aiming down sights: seconds to raise, zoom, and how much spread remains
//   mobility  1 = full walking speed
const base = {
  slot: 'primary',
  auto: true,
  pellets: 1,
  range: 120,
  legs: 0.8,
  scope: false,
};

export const WEAPONS = {
  carbine: {
    ...base,
    id: 'carbine', name: 'NF-4 Carbine', note: 'Steady at any range',
    magazineSize: 30, reserveAmmo: 180, roundsPerMinute: 640, reloadSeconds: 2.3,
    damage: { body: 34, head: 100 }, falloff: { from: 32, to: 70, least: 0.7 },
    recoil: { up: 0.0105, side: 0.0045, recovery: 7 },
    spread: { base: 0.011, perShot: 0.0032, moving: 0.016, airborne: 0.05, max: 0.055 },
    aim: { seconds: 0.22, zoom: 1.35, spread: 0.14 }, mobility: 0.95,
  },
  compact: {
    ...base,
    id: 'compact', name: 'NF-2 Compact', note: 'Fast and light up close',
    magazineSize: 32, reserveAmmo: 192, roundsPerMinute: 850, reloadSeconds: 1.9,
    damage: { body: 26, head: 65 }, falloff: { from: 14, to: 38, least: 0.5 },
    recoil: { up: 0.0075, side: 0.006, recovery: 8 },
    spread: { base: 0.013, perShot: 0.0024, moving: 0.009, airborne: 0.035, max: 0.05 },
    aim: { seconds: 0.16, zoom: 1.2, spread: 0.24 }, mobility: 1.06, quiet: true,
  },
  marksman: {
    ...base,
    id: 'marksman', name: 'NF-7 Marksman', note: 'Slow, accurate, long range',
    auto: false, scope: true,
    magazineSize: 12, reserveAmmo: 60, roundsPerMinute: 210, reloadSeconds: 2.7,
    damage: { body: 72, head: 160 }, falloff: { from: 80, to: 120, least: 0.9 },
    recoil: { up: 0.03, side: 0.007, recovery: 5 },
    spread: { base: 0.03, perShot: 0.012, moving: 0.03, airborne: 0.08, max: 0.09 },
    aim: { seconds: 0.32, zoom: 4, spread: 0.01 }, mobility: 0.88,
  },
  breacher: {
    ...base,
    id: 'breacher', name: 'NF-12 Breacher', note: 'Eight pellets, close range',
    auto: false, pellets: 8, pump: true, reloadBy: 'shells',
    magazineSize: 7, reserveAmmo: 35, roundsPerMinute: 72, reloadSeconds: 3.3,
    damage: { body: 17, head: 24 }, falloff: { from: 8, to: 24, least: 0.25 },
    recoil: { up: 0.045, side: 0.01, recovery: 5 },
    spread: { base: 0.05, perShot: 0, moving: 0.008, airborne: 0.02, max: 0.075 },
    aim: { seconds: 0.2, zoom: 1.15, spread: 0.72 }, mobility: 0.96,
  },
  sidearm: {
    ...base,
    id: 'sidearm', name: 'NF-1 Sidearm', note: 'Backup when you run dry',
    slot: 'secondary', auto: false,
    magazineSize: 15, reserveAmmo: 60, roundsPerMinute: 400, reloadSeconds: 1.5,
    damage: { body: 30, head: 80 }, falloff: { from: 16, to: 45, least: 0.55 },
    recoil: { up: 0.016, side: 0.005, recovery: 9 },
    spread: { base: 0.01, perShot: 0.007, moving: 0.01, airborne: 0.04, max: 0.05 },
    aim: { seconds: 0.14, zoom: 1.2, spread: 0.2 }, mobility: 1.1,
  },
};

export const PRIMARIES = Object.values(WEAPONS).filter((weapon) => weapon.slot === 'primary');

export function createGun(id) {
  const config = WEAPONS[id];
  return {
    config,
    ammo: config.magazineSize,
    reserve: config.reserveAmmo,
    cooldown: 0,
    reloadLeft: 0,
    heat: 0, // extra spread from continuous fire
    spread: config.spread.base,
    recoilPitch: 0, // recoil that is still settling back down
    kick: 0, // 1 right after a shot, then fades: drives the weapon animation
    sinceShot: 99,
    triggerHeld: false,
  };
}
