import { MAX_ARMOR, MAX_HEALTH } from '../combat/damage.js';
import { createGun } from '../weapons/weaponConfig.js';

// One soldier. The human player and every bot use the same shape,
// so movement, weapons and damage work the same way for everyone.
export function createSoldier({ id, team, name, isPlayer = false, primary = 'carbine' }) {
  return {
    id, team, name, isPlayer, primary,
    nextPrimary: primary, // a loadout change takes effect at the next respawn
    position: { x: 0, y: 0, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    takedowns: 0, headshots: 0, deaths: 0, score: 0, shotsFired: 0, shotsHit: 0,
    guns: [], gunIndex: 0,
    get gun() { return this.guns[this.gunIndex]; },
    lastShotAt: -99,
  };
}

export function spawnSoldier(soldier, { x, z, yaw }, { shield = 0 } = {}) {
  soldier.primary = soldier.nextPrimary;
  Object.assign(soldier.position, { x, y: 0, z });
  Object.assign(soldier.velocity, { x: 0, y: 0, z: 0 });
  Object.assign(soldier, {
    yaw, pitch: 0, grounded: true, sprinting: false, crouch: 0, mobility: 1,
    health: MAX_HEALTH, armor: MAX_ARMOR, alive: true, respawnLeft: 0, shieldLeft: shield,
    sinceHurt: 99, flinch: 0, lastAttacker: null, diedAt: 0, fall: null,
    guns: [createGun(soldier.primary), createGun('sidearm')], gunIndex: 0,
    switchLeft: 0, ads: 0, aimPoint: null,
  });
}
