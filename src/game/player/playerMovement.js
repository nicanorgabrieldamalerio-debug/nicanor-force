import { movePlayer } from '../physics/collision.js';

export const EYE_HEIGHT = 1.64;
export const CROUCH_DROP = 0.5;
export const MAX_PITCH = 1.5;
export const WALK_SPEED = 4.4;
export const SPRINT_SPEED = 6.8;
const CROUCH_SPEED = 2.4;
const JUMP_SPEED = 5.4;
const GRAVITY = 15;
const GROUND_GRIP = 13; // how quickly the player reaches the wanted speed
const AIR_GRIP = 2.5;

export const eyeHeight = (soldier) => EYE_HEIGHT - CROUCH_DROP * (soldier.crouch ?? 0);

// Moves any soldier, human or bot. "input" says what they want to do.
export function updatePlayer(player, input, dt, colliders) {
  // Sprinting only works while moving forward
  player.sprinting = Boolean(input.sprint) && input.forward > 0 && !input.fire && !input.aim && !input.crouch;
  const crouch = player.crouch ?? 0;
  player.crouch = Math.max(0, Math.min(1, crouch + (input.crouch ? 1 : -1) * dt * 6));

  let speed = player.sprinting ? SPRINT_SPEED : WALK_SPEED;
  speed += (CROUCH_SPEED - speed) * player.crouch;
  speed *= player.mobility ?? 1;
  if (input.aim) speed *= 0.62;

  // Without this, moving diagonally would be 41% faster
  const length = Math.max(1, Math.hypot(input.forward, input.right));
  const forward = (input.forward / length) * speed;
  const right = (input.right / length) * speed;
  const targetX = right * Math.cos(player.yaw) - forward * Math.sin(player.yaw);
  const targetZ = -right * Math.sin(player.yaw) - forward * Math.cos(player.yaw);

  const { velocity } = player;
  const blend = 1 - Math.exp(-(player.grounded ? GROUND_GRIP : AIR_GRIP) * dt);
  velocity.x += (targetX - velocity.x) * blend;
  velocity.z += (targetZ - velocity.z) * blend;

  if (input.jump && player.grounded) velocity.y = JUMP_SPEED;
  velocity.y -= GRAVITY * dt;

  player.grounded = movePlayer(player.position, velocity, dt, colliders);
}
