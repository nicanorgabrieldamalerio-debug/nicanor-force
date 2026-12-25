import { MODES, POINTS_PER_TAKEDOWN, HEADSHOT_BONUS } from '../../../shared/matchRules.js';

export const RESPAWN_SECONDS = 4;
const REGEN_DELAY = 5;
const REGEN_PER_SECOND = 28;
export const MAX_HEALTH = 100;
export const MAX_ARMOR = 50;

export function weaponDamage(config, zone, distance) {
  const { from, to, least } = config.falloff;
  const fade = Math.max(0, Math.min(1, (distance - from) / (to - from)));
  const full = zone === 'legs' ? config.damage.body * config.legs : config.damage[zone];
  return full * (1 - (1 - least) * fade);
}

export function recordTakedown(session, attacker, zone) {
  attacker.takedowns += 1;
  if (zone === 'head') attacker.headshots += 1;
  attacker.score = attacker.takedowns * POINTS_PER_TAKEDOWN + attacker.headshots * HEADSHOT_BONUS;
  if (session.mode === 'team') {
    const { scoreLimit } = MODES.team;
    session.teamScore[attacker.team] = Math.min(scoreLimit, session.teamScore[attacker.team] + 1);
  }
}

export function damageSoldier(session, victim, attacker, amount, zone, direction) {
  if (!victim.alive || victim.shieldLeft > 0) return false;
  // Armor soaks up half of every hit until it breaks
  const absorbed = Math.min(victim.armor, amount * 0.5);
  victim.armor -= absorbed;
  victim.health -= amount - absorbed;
  victim.sinceHurt = 0;
  victim.flinch = 1;
  victim.lastAttacker = attacker;
  if (victim.isPlayer) {
    session.events.push({ type: 'hurt', from: { x: attacker.position.x, z: attacker.position.z }, amount });
  }
  if (victim.health > 0) return false;

  victim.health = 0;
  victim.alive = false;
  victim.deaths += 1;
  victim.respawnLeft = RESPAWN_SECONDS;
  victim.diedAt = session.time;
  victim.ads = 0;
  // Which way to fall: 1 = shot from the front, so the body goes backward
  const facing = -Math.sin(victim.yaw) * direction.x - Math.cos(victim.yaw) * direction.z;
  victim.fall = { back: facing < 0 ? 1 : -1, twist: Math.random() * 0.8 - 0.4 };
  recordTakedown(session, attacker, zone);
  session.events.push({ type: 'takedown', attacker, victim, zone, weapon: attacker.gun.config.name });
  return true;
}

export function recover(soldier, dt) {
  soldier.sinceHurt += dt;
  soldier.flinch = Math.max(0, soldier.flinch - dt * 5);
  soldier.shieldLeft = Math.max(0, soldier.shieldLeft - dt);
  if (soldier.sinceHurt > REGEN_DELAY) {
    soldier.health = Math.min(MAX_HEALTH, soldier.health + REGEN_PER_SECOND * dt);
  }
}
