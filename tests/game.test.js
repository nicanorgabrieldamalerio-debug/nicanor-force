import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createDummies, damageDummy, rayDummies, updateDummies } from '../src/game/combat/dummies.js';
import { dockyard } from '../src/game/maps/dockyard.js';
import { trainingRange } from '../src/game/maps/trainingRange.js';
import { PLAYER_RADIUS, movePlayer, rayWorld } from '../src/game/physics/collision.js';
import { createNavigation } from '../src/game/bots/navigation.js';
import { damageSoldier, recover, weaponDamage } from '../src/game/combat/damage.js';
import { raySoldiers } from '../src/game/combat/hitboxes.js';
import { resetSession, session, updateClock, updateSession } from '../src/game/session.js';
import { WEAPONS } from '../src/game/weapons/weaponConfig.js';
import { WALK_SPEED, updatePlayer } from '../src/game/player/playerMovement.js';

const wall = { min: [2, 0, -5], max: [3, 3, 5] };
const still = { forward: 0, right: 0, sprint: false, jump: false, fire: false };

test('a wall stops the player, even at high speed', () => {
  const position = { x: 0, y: 0, z: 0 };
  movePlayer(position, { x: 200, y: 0, z: 0 }, 0.05, [wall]);
  assert.ok(Math.abs(position.x - (2 - PLAYER_RADIUS)) < 1e-6);
});

test('the player slides along a wall', () => {
  const position = { x: 1.6, y: 0, z: 0 };
  movePlayer(position, { x: 4, y: 0, z: 4 }, 0.1, [wall]);
  assert.ok(position.z > 0.39);
});

test('jumping leaves the ground and lands again', () => {
  const player = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true };
  let peak = 0;
  for (let i = 0; i < 90; i += 1) {
    updatePlayer(player, { ...still, jump: i === 0 }, 1 / 60, []);
    peak = Math.max(peak, player.position.y);
  }
  assert.ok(peak > 0.85 && peak < 1.1, `peak was ${peak}`);
  assert.equal(player.position.y, 0);
  assert.equal(player.grounded, true);
});

test('diagonal movement is not faster than straight movement', () => {
  const player = { position: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, grounded: true };
  for (let i = 0; i < 120; i += 1) updatePlayer(player, { ...still, forward: 1, right: 1 }, 1 / 60, []);
  assert.ok(Math.hypot(player.velocity.x, player.velocity.z) <= WALK_SPEED + 1e-6);
});

test('no starting point is stuck inside an object', () => {
  const start = trainingRange.playerStart;
  const places = [
    [trainingRange, [...trainingRange.dummyPoints, [start.x, start.z]]],
    [dockyard, dockyard.spawns.flat().map(({ x, z }) => [x, z])],
  ];
  for (const [map, points] of places) {
    for (const [x, z] of points) {
      const blocked = map.colliders.some(
        ({ min, max }) => min[1] < 1.8 && x + 0.4 > min[0] && x - 0.4 < max[0] && z + 0.4 > min[2] && z - 0.4 < max[2],
      );
      assert.equal(blocked, false, `${map.name}: point ${x}, ${z} is blocked`);
    }
  }
});

test('bots can walk from both bases to every post', () => {
  const { findPath, isOpen } = createNavigation(dockyard);
  for (const team of dockyard.spawns) {
    for (const [x, z] of dockyard.posts) {
      assert.ok(isOpen(x, z), `post ${x}, ${z} is blocked`);
      assert.ok(findPath(team[0], { x, z }), `no way to ${x}, ${z}`);
    }
  }
});

test('both halves of the 5v5 map are identical', () => {
  const key = ([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`;
  const inside = dockyard.colliders.filter(({ min, max }) => max[0] < 34 && min[0] > -34 && max[2] < 24.9 && min[2] > -24.9);
  const centres = inside.map(({ min, max }) => [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2]);
  const all = new Set(centres.map(key));
  for (const [x, z] of centres) assert.ok(all.has(key([-x || 0, -z || 0])) || all.has(key([-x, -z])), `nothing opposite ${x}, ${z}`);
});

test('a full 5v5 bot match reaches a result with believable scores', () => {
  resetSession({ demo: true });
  for (let i = 0; i < 60 * 301 && !session.finished; i += 1) {
    updateSession({}, 1 / 60);
    updateClock(1 / 60);
    session.events.length = 0;
    for (const { position } of session.soldiers) assert.ok(Math.abs(position.x) <= 35 && Math.abs(position.z) <= 25 && position.y >= 0);
  }
  assert.ok(session.finished);
  assert.ok(Math.max(...session.teamScore) >= 15, session.teamScore.join(' - '));
  const takedowns = (team) => session.soldiers.filter((s) => s.team === team).reduce((sum, s) => sum + s.takedowns, 0);
  assert.equal(takedowns(0), session.teamScore[0]);
  assert.equal(takedowns(1), session.teamScore[1]);
});

test('teammates cannot be hurt, armor absorbs half, and health comes back', () => {
  resetSession({ mode: 'team' });
  const [player, friend] = session.soldiers;
  const enemy = session.soldiers[5];
  const forward = { x: 1, y: 0, z: 0 };
  session.soldiers.forEach((s, i) => Object.assign(s.position, { x: 30, z: 20 + i * 0.1 }));
  Object.assign(player.position, { x: -33, z: 0 });
  Object.assign(friend.position, { x: -31, z: 0 });
  const others = session.soldiers.filter((s) => s.team !== player.team);
  assert.equal(raySoldiers({ x: -33, y: 1.2, z: 0 }, forward, others, 5), null);
  damageSoldier(session, enemy, player, 40, 'body', forward);
  assert.equal(enemy.health, 80);
  assert.equal(enemy.armor, 30);
  for (let i = 0; i < 60 * 8; i += 1) recover(enemy, 1 / 60);
  assert.equal(enemy.health, 100);
});

test('damage drops with distance', () => {
  const { carbine } = WEAPONS;
  assert.equal(weaponDamage(carbine, 'body', 10), 34);
  assert.ok(Math.abs(weaponDamage(carbine, 'body', 100) - 34 * 0.7) < 1e-9);
});

test('a bullet hits the head, the body, or the wall in front', () => {
  const dummy = { x: 0, z: -10, health: 100 };
  const forward = { x: 0, y: 0, z: -1 };
  assert.equal(rayDummies({ x: 0, y: 1.66, z: 0 }, forward, [dummy], 100).zone, 'head');
  assert.equal(rayDummies({ x: 0, y: 1.1, z: 0 }, forward, [dummy], 100).zone, 'body');

  const cover = { min: [-1, 0, -6], max: [1, 3, -5] };
  const hit = rayWorld({ x: 0, y: 1.1, z: 0 }, forward, [cover], 100);
  assert.equal(hit.distance, 5);
  assert.equal(rayDummies({ x: 0, y: 1.1, z: 0 }, forward, [dummy], hit.distance), null);
});

test('dummies start on different points and come back after a takedown', () => {
  const dummies = createDummies();
  assert.equal(new Set(dummies.map((dummy) => dummy.pointIndex)).size, dummies.length);
  assert.equal(damageDummy(dummies[0], 34), false);
  assert.equal(damageDummy(dummies[0], 100), true);
  updateDummies(dummies, 3);
  assert.equal(dummies[0].health, 100);
  assert.equal(new Set(dummies.map((dummy) => dummy.pointIndex)).size, dummies.length);
});
