import { trainingRange } from '../maps/trainingRange.js';
import { rayBox, raySphere } from '../physics/collision.js';

const { dummyPoints } = trainingRange;

export const DUMMY_COUNT = 6;
export const DUMMY_HEALTH = 100;
const RESPAWN_SECONDS = 2.2;

// Hit areas, measured from the dummy's feet. TargetDummies.jsx draws the same sizes.
export const HEAD = { height: 1.66, radius: 0.16 };
export const TORSO = { bottom: 0.72, top: 1.46, halfWidth: 0.25 };

const place = (dummy, pointIndex) => {
  const [x, z] = dummyPoints[pointIndex];
  Object.assign(dummy, { pointIndex, x, z, health: DUMMY_HEALTH, respawnLeft: 0, flash: 0 });
  dummy.yaw = Math.atan2(-x, -z) + (Math.random() - 0.5); // roughly face the arena centre
  return dummy;
};

export function createDummies(random = Math.random) {
  const points = dummyPoints.map((_, index) => index);
  return Array.from({ length: DUMMY_COUNT }, () => {
    const [pointIndex] = points.splice(Math.floor(random() * points.length), 1);
    return place({}, pointIndex);
  });
}

export function updateDummies(dummies, dt) {
  for (const dummy of dummies) {
    dummy.flash = Math.max(0, dummy.flash - dt * 6);
    if (dummy.health > 0) continue;
    dummy.respawnLeft -= dt;
    if (dummy.respawnLeft > 0) continue;
    const used = new Set(dummies.map((other) => other.pointIndex));
    const free = dummyPoints.map((_, index) => index).filter((index) => !used.has(index));
    place(dummy, free[Math.floor(Math.random() * free.length)]);
  }
}

// Returns true when this hit takes the dummy down.
export function damageDummy(dummy, damage) {
  if (dummy.health <= 0) return false; // a second pellet from the same shot
  dummy.health -= damage;
  dummy.flash = 1;
  if (dummy.health > 0) return false;
  dummy.respawnLeft = RESPAWN_SECONDS;
  return true;
}

export function rayDummies(origin, direction, dummies, range) {
  let closest = null;
  const consider = (hit, dummy, zone) => {
    if (hit && hit.distance <= range && (!closest || hit.distance < closest.distance)) {
      closest = { distance: hit.distance, victim: dummy, zone };
    }
  };
  for (const dummy of dummies) {
    if (dummy.health <= 0) continue;
    const { x, z } = dummy;
    consider(raySphere(origin, direction, [x, HEAD.height, z], HEAD.radius), dummy, 'head');
    const torso = {
      min: [x - TORSO.halfWidth, TORSO.bottom, z - TORSO.halfWidth],
      max: [x + TORSO.halfWidth, TORSO.top, z + TORSO.halfWidth],
    };
    consider(rayBox(origin, direction, torso), dummy, 'body');
  }
  return closest;
}
