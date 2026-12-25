// Box collision for the player and ray tests for bullets.
// Pure functions with no Three.js or browser code, so they can be unit tested
// here and reused on the server when multiplayer arrives.
//
// A collider is { min: [x, y, z], max: [x, y, z] } in metres. The ground is y = 0.

export const PLAYER_RADIUS = 0.35;
export const PLAYER_HEIGHT = 1.8;

const EPSILON = 1e-4;
const MAX_STEP = 0.2; // shorter than the thinnest wall, so the player cannot pass through one
const AXES = ['x', 'y', 'z'];

function overlaps(position, { min, max }, height) {
  return (
    position.x + PLAYER_RADIUS > min[0] + EPSILON &&
    position.x - PLAYER_RADIUS < max[0] - EPSILON &&
    position.y + height > min[1] + EPSILON &&
    position.y < max[1] - EPSILON &&
    position.z + PLAYER_RADIUS > min[2] + EPSILON &&
    position.z - PLAYER_RADIUS < max[2] - EPSILON
  );
}

// Moves one axis at a time, which makes the player slide along walls.
// Changes position and velocity. Returns true when standing on something.
export function movePlayer(position, velocity, dt, colliders, height = PLAYER_HEIGHT) {
  const distance = Math.hypot(velocity.x, velocity.y, velocity.z) * dt;
  const steps = Math.max(1, Math.ceil(distance / MAX_STEP));
  const stepTime = dt / steps;
  let grounded = false;

  for (let step = 0; step < steps; step += 1) {
    for (let axis = 0; axis < 3; axis += 1) {
      const key = AXES[axis];
      const movement = velocity[key] * stepTime;
      if (movement === 0) continue;
      position[key] += movement;

      for (const collider of colliders) {
        if (!overlaps(position, collider, height)) continue;
        const before = key === 'y' ? 0 : PLAYER_RADIUS;
        const after = key === 'y' ? height : PLAYER_RADIUS;
        position[key] = movement > 0 ? collider.min[axis] - after : collider.max[axis] + before;
        velocity[key] = 0;
        if (key === 'y' && movement < 0) grounded = true;
      }
    }
    if (position.y <= 0) {
      position.y = 0;
      velocity.y = Math.max(0, velocity.y);
      grounded = true;
    }
  }
  return grounded;
}

// Returns { distance, normal } or null. direction must have length 1.
export function rayBox(origin, direction, { min, max }) {
  let near = 0;
  let far = Infinity;
  let hitAxis = -1;

  for (let axis = 0; axis < 3; axis += 1) {
    const start = origin[AXES[axis]];
    const slope = direction[AXES[axis]];
    if (Math.abs(slope) < 1e-9) {
      if (start < min[axis] || start > max[axis]) return null;
      continue;
    }
    let enter = (min[axis] - start) / slope;
    let leave = (max[axis] - start) / slope;
    if (enter > leave) [enter, leave] = [leave, enter];
    if (enter > near) {
      near = enter;
      hitAxis = axis;
    }
    far = Math.min(far, leave);
    if (near > far) return null;
  }
  if (hitAxis === -1) return null; // the ray started inside the box

  const normal = [0, 0, 0];
  normal[hitAxis] = direction[AXES[hitAxis]] > 0 ? -1 : 1;
  return { distance: near, normal };
}

export function raySphere(origin, direction, center, radius) {
  const x = origin.x - center[0];
  const y = origin.y - center[1];
  const z = origin.z - center[2];
  const b = x * direction.x + y * direction.y + z * direction.z;
  const c = x * x + y * y + z * z - radius * radius;
  const discriminant = b * b - c;
  if (discriminant < 0) return null;
  const distance = -b - Math.sqrt(discriminant);
  return distance >= 0 ? { distance } : null;
}

export function rayWorld(origin, direction, colliders, range) {
  let closest = null;
  if (direction.y < 0) {
    const distance = -origin.y / direction.y;
    if (distance <= range) closest = { distance, normal: [0, 1, 0] };
  }
  for (const collider of colliders) {
    const hit = rayBox(origin, direction, collider);
    if (hit && hit.distance <= range && (!closest || hit.distance < closest.distance)) closest = hit;
  }
  return closest;
}

// True when nothing solid is between two points
export function clearLine(from, to, colliders) {
  const x = to.x - from.x;
  const y = to.y - from.y;
  const z = to.z - from.z;
  const length = Math.hypot(x, y, z);
  if (length < 0.01) return true;
  const direction = { x: x / length, y: y / length, z: z / length };
  for (const collider of colliders) {
    const hit = rayBox(from, direction, collider);
    if (hit && hit.distance < length) return false;
  }
  return true;
}
