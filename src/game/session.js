import { MODES } from '../../shared/matchRules.js';
import { createUuid } from '../utils/uuid.js';
import { createBrain, resetBrain, updateBot } from './bots/botBrain.js';
import { createNavigation } from './bots/navigation.js';
import { recover } from './combat/damage.js';
import { createDummies, updateDummies } from './combat/dummies.js';
import { MAPS } from './maps/index.js';
import { updatePlayer } from './player/playerMovement.js';
import { createSoldier, spawnSoldier } from './soldiers/soldier.js';
import { PRIMARIES } from './weapons/weaponConfig.js';
import { switchWeapon, updateWeapon } from './weapons/weaponSystem.js';

// The live state of the match. updateSession() changes it directly every frame.
// It has no graphics or browser code, so tests can play a whole match in Node.js,
// and a multiplayer server can run the same files later.
export const session = {};

export const TEAMS = [
  { name: 'Nicanor Force', short: 'NF', color: '#6fb0ff' },
  { name: 'Red Talon', short: 'RT', color: '#ff7a5c' },
];
const NAMES = [
  ['You', 'Bantay', 'Sibat', 'Lakan', 'Amihan'],
  ['Viper', 'Rourke', 'Kestrel', 'Dagger', 'Onyx'],
];
const COUNTDOWN = 3;
const SPAWN_SHIELD = 1.5;

const navigationFor = new Map();
function navigation(map) {
  if (!navigationFor.has(map.id)) navigationFor.set(map.id, createNavigation(map));
  return navigationFor.get(map.id);
}

// demo: bots play everyone, for the battle behind the main menu
export function resetSession({ mode = 'team', primary = 'carbine', difficulty = 'regular', playerName = '', demo = false } = {}) {
  const map = MAPS[mode];
  Object.assign(session, {
    mode, map, demo, difficulty,
    navigation: mode === 'team' ? navigation(map) : null,
    matchId: createUuid(),
    time: 0,
    timeLeft: MODES[mode].seconds,
    countdown: demo ? 0 : COUNTDOWN,
    finished: false,
    teamScore: [0, 0],
    events: [],
    dummies: mode === 'range' ? createDummies() : [],
    stuckCount: 0,
  });

  const weapons = ['carbine', 'compact', 'carbine', 'breacher', 'marksman'];
  session.soldiers = mode === 'range'
    ? [createSoldier({ id: 0, team: 0, name: 'You', isPlayer: true, primary })]
    : [0, 1].flatMap((team) => NAMES[team].map((name, index) => {
      const isPlayer = team === 0 && index === 0 && !demo;
      const soldier = createSoldier({ id: team * 5 + index, team, name, isPlayer, primary: isPlayer ? primary : weapons[index] });
      if (!isPlayer) {
        soldier.brain = createBrain({
          // Teammates always play at the regular level. The setting changes the enemies.
          difficulty: team === 0 || demo ? 'regular' : difficulty,
          companion: team === 0 && (index === 1 || index === 2),
        });
      }
      return soldier;
    }));
  session.player = session.soldiers[0];
  if (playerName && !demo) session.player.name = playerName;

  if (mode === 'range') spawnSoldier(session.player, map.playerStart);
  else session.soldiers.forEach((soldier) => spawnSoldier(soldier, map.spawns[soldier.team][soldier.id % 5]));
}

// The spawn point farthest from danger. Uses the other base when the enemy has taken ours.
export function chooseSpawn(team) {
  const enemies = session.soldiers.filter((soldier) => soldier.team !== team && soldier.alive);
  const friends = session.soldiers.filter((soldier) => soldier.team === team && soldier.alive);
  const gap = (point, list) => Math.min(60, ...list.map(({ position }) => Math.hypot(position.x - point.x, position.z - point.z)));
  const value = (point) => gap(point, enemies) + (gap(point, friends) < 1.2 ? -100 : 0) + Math.random() * 3;
  const best = (list) => list.map((point) => [value(point), point]).sort((a, b) => b[0] - a[0])[0];
  const home = best(session.map.spawns[team]);
  if (home[0] > 13) return home[1];
  const away = best(session.map.spawns[1 - team]);
  return away[0] > home[0] ? away[1] : home[1];
}

function respawn(soldier) {
  if (soldier.brain) {
    resetBrain(soldier.brain);
    if (Math.random() < 0.35) soldier.nextPrimary = PRIMARIES[Math.floor(Math.random() * PRIMARIES.length)].id;
  }
  spawnSoldier(soldier, chooseSpawn(soldier.team), { shield: SPAWN_SHIELD });
  if (soldier.isPlayer) session.events.push({ type: 'respawn' });
}

const IDLE = { forward: 0, right: 0 };

export function updateSession(input, dt) {
  session.time += dt;
  if (session.countdown > 0) {
    session.countdown = Math.max(0, session.countdown - dt);
    // Weapons can be checked and swapped, but nobody can move or fire yet
    for (const soldier of session.soldiers) updateWeapon(session, soldier, IDLE, dt);
    return;
  }

  for (const soldier of session.soldiers) {
    if (!soldier.alive) {
      soldier.respawnLeft -= dt;
      if (soldier.respawnLeft <= 0) respawn(soldier);
      continue;
    }
    const wants = soldier.isPlayer ? input : updateBot(session, soldier, dt);
    if (wants.weapon !== undefined && wants.weapon !== null) switchWeapon(soldier, wants.weapon);
    updatePlayer(soldier, wants, dt, session.map.colliders);
    updateWeapon(session, soldier, wants, dt);
    recover(soldier, dt);
  }
  updateDummies(session.dummies, dt);
}

export function updateClock(dt) {
  if (session.countdown > 0 || session.finished) return;
  session.timeLeft = Math.max(0, session.timeLeft - dt);
  const { scoreLimit } = MODES[session.mode];
  if (session.timeLeft === 0 || (scoreLimit && Math.max(...session.teamScore) >= scoreLimit)) session.finished = true;
}

resetSession({ demo: true });
