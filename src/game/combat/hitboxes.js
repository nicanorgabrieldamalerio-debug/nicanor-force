import { rayBox, raySphere } from '../physics/collision.js';
import { CROUCH_DROP } from '../player/playerMovement.js';

// Where bullets can hit a soldier, measured from their feet
export const HEAD_HEIGHT = 1.7;
const HEAD_RADIUS = 0.135;
const HALF_WIDTH = 0.25;

export function raySoldiers(origin, direction, soldiers, range) {
  let closest = null;
  const consider = (hit, victim, zone) => {
    if (hit && hit.distance <= range && (!closest || hit.distance < closest.distance)) {
      closest = { distance: hit.distance, victim, zone };
    }
  };
  for (const victim of soldiers) {
    if (!victim.alive) continue;
    const { x, y, z } = victim.position;
    // Skip soldiers the bullet passes far away from
    const along = (x - origin.x) * direction.x + (z - origin.z) * direction.z;
    if (along < -1) continue;
    const drop = CROUCH_DROP * victim.crouch;
    consider(raySphere(origin, direction, [x, y + HEAD_HEIGHT - drop, z], HEAD_RADIUS), victim, 'head');
    const part = (bottom, top) => ({
      min: [x - HALF_WIDTH, y + bottom, z - HALF_WIDTH],
      max: [x + HALF_WIDTH, y + top, z + HALF_WIDTH],
    });
    consider(rayBox(origin, direction, part(0.9 - drop, 1.56 - drop)), victim, 'body');
    consider(rayBox(origin, direction, part(0, 0.9 - drop)), victim, 'legs');
  }
  return closest;
}
