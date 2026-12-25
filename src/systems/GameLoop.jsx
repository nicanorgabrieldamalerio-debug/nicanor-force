import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { playEmpty, playHit, playHurt, playReload, playShot, playSignal } from '../game/audio/sound.js';
import { rayDummies } from '../game/combat/dummies.js';
import { raySoldiers } from '../game/combat/hitboxes.js';
import { rayWorld } from '../game/physics/collision.js';
import { clearInput, input, listenForInput, setCrouch, updateEdgeTurn } from '../game/player/input.js';
import { eyeHeight } from '../game/player/playerMovement.js';
import { resetSession, session, updateClock, updateSession } from '../game/session.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

// The longest step the simulation takes at once. After a stutter, everyone
// moves a little less instead of jumping across the map.
const MAX_FRAME = 0.05;

// Slow camera moves behind the main menu: [from, to, look at]
const MENU_SHOTS = [
  [[7.6, 2.2, 3], [6.6, 2, 1.6], [-9, 1.4, 0]],
  [[-12, 1.9, 8.6], [-13.5, 1.8, 7], [-9, 1.3, -6]],
  [[12.5, 3.6, 23], [8, 3.2, 23], [-1, 1, 8]],
  [[22.6, 2.1, -1.4], [21, 1.9, -0.4], [8, 1.4, 1.5]],
];
const SHOT_SECONDS = 9;

const from = new THREE.Vector3();
const to = new THREE.Vector3();
let eventId = 0;

function placeMenuCamera(camera, time) {
  const [start, end, look] = MENU_SHOTS[Math.floor(time / SHOT_SECONDS) % MENU_SHOTS.length];
  camera.position.lerpVectors(from.fromArray(start), to.fromArray(end), (time % SHOT_SECONDS) / SHOT_SECONDS);
  // Look slightly left of the subject, because the menu covers the left side
  camera.lookAt(...look);
  camera.rotateY(0.22);
}

const { lerp } = THREE.MathUtils;
const forward = new THREE.Vector3();
let boom = 2.4; // how far the third-person camera is behind the player right now

// Over the right shoulder. Moves closer when a wall is behind, and when aiming.
function placeThirdPersonCamera(camera, dt) {
  const { position, yaw, pitch, ads } = session.player;
  const { colliders } = session.map;
  const eye = { x: position.x, y: position.y + eyeHeight(session.player) + lerp(0.1, 0.02, ads), z: position.z };
  const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) };
  const side = lerp(0.58, 0.46, ads);
  const wall = rayWorld(eye, right, colliders, side + 0.2);
  const reach = wall ? Math.max(0, wall.distance - 0.2) : side;
  const shoulder = { x: eye.x + right.x * reach, y: eye.y, z: eye.z + right.z * reach };

  forward.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const wanted = lerp(2.5, 1.25, ads);
  const behind = rayWorld(shoulder, { x: -forward.x, y: -forward.y, z: -forward.z }, colliders, wanted + 0.25);
  const free = behind ? Math.max(0.15, behind.distance - 0.25) : wanted;
  // Pull in at once so the camera never enters a wall, and ease back out
  boom = Math.min(free, THREE.MathUtils.damp(boom, free, 7, dt));
  session.cameraTooClose = boom < 0.75;
  camera.position.set(shoulder.x - forward.x * boom, shoulder.y - forward.y * boom, shoulder.z - forward.z * boom);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
}

// Finds what the crosshair is on. Bullets in third person fly toward that point.
function findAim(camera) {
  const { player, dummies, map } = session;
  if (!player.alive) {
    player.aimPoint = null;
    return;
  }
  forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
  const start = session.thirdPerson ? boom + 0.35 : 0;
  const origin = { x: camera.position.x + forward.x * start, y: camera.position.y + forward.y * start, z: camera.position.z + forward.z * start };
  const range = 120;
  const wall = rayWorld(origin, forward, map.colliders, range);
  const limit = wall?.distance ?? range;
  const enemies = session.soldiers.filter((soldier) => soldier.team !== player.team);
  const target = raySoldiers(origin, forward, enemies, limit) ?? rayDummies(origin, forward, dummies, limit);
  const distance = target?.distance ?? limit;
  player.aimPoint = session.thirdPerson
    ? { x: origin.x + forward.x * distance, y: origin.y + forward.y * distance, z: origin.z + forward.z * distance }
    : null;
  session.onEnemy = Boolean(target);

  // Close to an enemy counts as well, for the touch controls
  session.nearEnemy = session.onEnemy;
  if (useGameStore.getState().control === 'touch' && !session.nearEnemy) {
    for (const { position, alive } of enemies) {
      if (!alive) continue;
      const x = position.x - origin.x;
      const y = position.y + 1.2 - origin.y;
      const z = position.z - origin.z;
      const away = Math.hypot(x, y, z);
      if (away < limit && (x * forward.x + y * forward.y + z * forward.z) / away > Math.cos(0.02 + 0.55 / away)) session.nearEnemy = true;
    }
  }
}

function placePlayerCamera(camera, dt = 0) {
  const { player } = session;
  const { position, yaw, pitch } = player;
  // A telescopic sight always looks through the scope
  session.thirdPerson = player.alive && useSettingsStore.getState().view === 'third' && !(player.gun.config.scope && player.ads > 0.55);
  if (session.thirdPerson) {
    placeThirdPersonCamera(camera, dt);
    return;
  }
  if (player.alive) {
    camera.position.set(position.x, position.y + eyeHeight(player), position.z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    return;
  }
  // Taken down: pull back and watch from above
  const origin = { x: position.x, y: position.y + 1.2, z: position.z };
  const out = Math.min(1, (session.time - player.diedAt) / 0.8);
  from.set(Math.sin(yaw + 0.5) * 2.6, 1.5, Math.cos(yaw + 0.5) * 2.6);
  const length = from.length();
  from.divideScalar(length);
  const wall = rayWorld(origin, from, session.map.colliders, length);
  const distance = Math.max(0.3, (wall ? wall.distance - 0.25 : length) * (0.4 + 0.6 * out));
  camera.position.copy(origin).addScaledVector(from, distance);
  camera.lookAt(position.x, position.y + 0.4, position.z);
}

// Copies changed values to the interface store
function syncInterface() {
  const { player, teamScore } = session;
  const { gun } = player;
  const next = {
    timeLeft: Math.ceil(session.timeLeft),
    countdown: Math.ceil(session.countdown),
    score: player.score,
    takedowns: player.takedowns,
    headshots: player.headshots,
    deaths: player.deaths,
    shotsFired: player.shotsFired,
    shotsHit: player.shotsHit,
    weapon: gun.config.name,
    ammo: gun.ammo,
    reserve: gun.reserve,
    reloading: gun.reloadLeft > 0,
    aiming: player.ads > 0.5,
    health: Math.ceil(player.health),
    armor: Math.ceil(player.armor),
    alive: player.alive,
    respawnIn: Math.max(0, Math.ceil(player.respawnLeft)),
  };
  const state = useGameStore.getState();
  const changes = {};
  for (const key of Object.keys(next)) if (state[key] !== next[key]) changes[key] = next[key];
  if (state.teamScore[0] !== teamScore[0] || state.teamScore[1] !== teamScore[1]) changes.teamScore = [...teamScore];
  if (Object.keys(changes).length) useGameStore.setState(changes);
}

function handleEvents(events, camera) {
  for (const event of events) {
    const state = useGameStore.getState();
    eventId += 1;
    if (event.type === 'shot') playShot(event.config, event.shooter.isPlayer, event.shooter.position, camera);
    else if (event.type === 'reload' && event.soldier.isPlayer) playReload(event.soldier.gun.config);
    else if (event.type === 'empty') playEmpty();
    else if (event.type === 'hit') {
      playHit(event.zone, event.takedown);
      useGameStore.setState({ hit: { id: eventId, zone: event.zone, takedown: event.takedown } });
    } else if (event.type === 'hurt') {
      playHurt();
      const { position, yaw } = session.player;
      // 0 = in front, positive = to the right
      const angle = yaw - Math.atan2(-(event.from.x - position.x), -(event.from.z - position.z));
      useGameStore.setState({ hurts: [...state.hurts.slice(-3), { id: eventId, angle }] });
    } else if (event.type === 'takedown') {
      const { attacker, victim, zone, weapon } = event;
      const line = { id: eventId, attacker: attacker.name, attackerTeam: attacker.team, victim: victim.name, victimTeam: victim.team, zone, weapon, mine: Boolean(attacker.isPlayer || victim.isPlayer) };
      const changes = { feed: [line, ...state.feed].slice(0, 5) };
      if (attacker.isPlayer) changes.popup = { id: eventId, zone };
      if (victim.isPlayer) changes.takenDownBy = { name: attacker.name, weapon };
      useGameStore.setState(changes);
    } else if (event.type === 'respawn') {
      setCrouch(false);
      useGameStore.setState({ hurts: [], hit: null });
    }
  }
}

function endMatch() {
  syncInterface();
  const [ours, theirs] = session.teamScore;
  playSignal(session.mode === 'range' || ours >= theirs);
  useGameStore.getState().setPhase('gameover');
  if (document.pointerLockElement) document.exitPointerLock();
}

export default function GameLoop() {
  const camera = useThree((state) => state.camera);
  const phase = useGameStore((state) => state.phase);
  const menuTime = useRef(0);

  useEffect(listenForInput, []);
  useEffect(() => {
    clearInput();
    // Bots fight on their own behind the menu
    if (phase === 'menu' && !(session.demo && useGameStore.getState().matchId === session.matchId)) {
      resetSession({ demo: true });
      // Skip the walk from the bases, so the menu opens in the middle of a fight
      for (let i = 0; i < 330; i += 1) updateSession(input, 1 / 30);
      session.events.length = 0;
      useGameStore.getState().resetMatch('team', session.matchId);
    }
  }, [phase]);

  // A negative priority runs before everything else in the frame.
  // (A positive one would switch off React Three Fiber's automatic drawing.)
  useFrame(({ size }, delta) => {
    const current = useGameStore.getState().phase;
    const dt = Math.min(delta, MAX_FRAME);
    session.frameEvents = [];

    if (current === 'menu' && session.demo) {
      session.thirdPerson = false;
      updateSession(input, dt);
      session.frameEvents = session.events.splice(0);
      menuTime.current += dt;
      placeMenuCamera(camera, menuTime.current);
    } else {
      if (current === 'playing') {
        updateEdgeTurn(dt);
        const { control } = useGameStore.getState();
        const helped = control === 'touch' && useSettingsStore.getState().autoFire && session.onEnemy && session.player.alive;
        // Semi-automatic weapons need the trigger released between shots
        const pull = helped && (session.player.gun.config.auto || !session.player.gun.triggerHeld);
        updateSession(pull ? { ...input, fire: true } : input, dt);
        input.weapon = null;
        updateClock(Math.min(delta, 0.5));
        session.frameEvents = session.events.splice(0);
        placePlayerCamera(camera, dt);
        camera.updateMatrixWorld();
        findAim(camera);
        handleEvents(session.frameEvents, camera);
        syncInterface();
      } else if (current !== 'menu') placePlayerCamera(camera);
    }

    // Zoom while aiming down sights
    const { player } = session;
    const { fov: baseFov } = useSettingsStore.getState();
    const zoom = current === 'menu' || !player.alive ? 1 : 1 + (player.gun.config.aim.zoom - 1) * player.ads ** 2;
    const fov = current === 'menu' ? 50 : (Math.atan(Math.tan((baseFov * Math.PI) / 360) / zoom) * 360) / Math.PI;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    if (current === 'playing') {
      const pixelsPerRadian = size.height / 2 / Math.tan((fov * Math.PI) / 360);
      const gap = Math.max(4, player.gun.spread * pixelsPerRadian);
      document.documentElement.style.setProperty('--spread', `${gap.toFixed(1)}px`);
      if (session.finished) endMatch();
    }
  }, -2);

  return null;
}
