import { damageDummy, rayDummies } from '../combat/dummies.js';
import { damageSoldier, recordTakedown, weaponDamage } from '../combat/damage.js';
import { raySoldiers } from '../combat/hitboxes.js';
import { rayWorld } from '../physics/collision.js';
import { MAX_PITCH, eyeHeight } from '../player/playerMovement.js';

export const SWITCH_SECONDS = 0.55;

function startReload(gun) {
  if (gun.reloadLeft > 0 || gun.ammo >= gun.config.magazineSize || gun.reserve <= 0) return false;
  gun.reloadLeft = gun.config.reloadSeconds;
  return true;
}

function finishReload(gun) {
  const moved = Math.min(gun.config.magazineSize - gun.ammo, gun.reserve);
  gun.reloadLeft = 0;
  gun.ammo += moved;
  gun.reserve -= moved;
}

// The view direction, moved to a random point inside the spread cone.
export function shotDirection(yaw, pitch, spread, random = Math.random) {
  const angle = random() * Math.PI * 2;
  const offset = Math.sqrt(random()) * spread;
  const right = Math.cos(angle) * offset;
  const up = Math.sin(angle) * offset;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const sinPitch = Math.sin(pitch);
  const cosPitch = Math.cos(pitch);
  const x = -sinYaw * cosPitch + right * cosYaw + up * sinYaw * sinPitch;
  const y = sinPitch + up * cosPitch;
  const z = -cosYaw * cosPitch - right * sinYaw + up * cosYaw * sinPitch;
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
}

// In third person the camera sits beside the shoulder, so the bullet has to turn a little
// to land where the crosshair is. aimPoint is set by the game loop.
function aimAngles({ yaw, pitch, aimPoint }, origin) {
  if (!aimPoint) return [yaw, pitch];
  const x = aimPoint.x - origin.x;
  const y = aimPoint.y - origin.y;
  const z = aimPoint.z - origin.z;
  return [Math.atan2(-x, -z), Math.atan2(y, Math.hypot(x, z))];
}

function fireBullet(session, shooter, origin) {
  const { config, spread } = shooter.gun;
  const direction = shotDirection(...aimAngles(shooter, origin), spread);
  const wall = rayWorld(origin, direction, session.map.colliders, config.range);
  // Walls stop bullets, so a target only counts when it is closer than the wall.
  const reach = wall?.distance ?? config.range;
  // Bullets pass through teammates: there is no friendly fire.
  const enemies = session.soldiers.filter((other) => other.team !== shooter.team);
  const target = raySoldiers(origin, direction, enemies, reach) ?? rayDummies(origin, direction, session.dummies, reach);

  const distance = target?.distance ?? wall?.distance ?? config.range;
  const end = {
    x: origin.x + direction.x * distance,
    y: origin.y + direction.y * distance,
    z: origin.z + direction.z * distance,
  };
  let takedown = false;
  if (target) {
    const amount = weaponDamage(config, target.zone, target.distance);
    if (session.dummies.includes(target.victim)) {
      takedown = damageDummy(target.victim, amount);
      if (takedown) {
        recordTakedown(session, shooter, target.zone);
        session.events.push({ type: 'takedown', attacker: shooter, victim: { name: 'Target', team: 1 }, zone: target.zone, weapon: config.name });
      }
    } else {
      takedown = damageSoldier(session, target.victim, shooter, amount, target.zone, direction);
    }
  }
  return {
    end,
    distance,
    zone: target?.zone ?? null,
    takedown,
    normal: !target && wall ? wall.normal : null,
    soldier: Boolean(target) && !session.dummies.includes(target.victim),
  };
}

function fire(session, shooter) {
  const { gun } = shooter;
  const { config } = gun;
  gun.ammo -= 1;
  gun.cooldown += 60 / config.roundsPerMinute;
  gun.kick = 1;
  gun.sinceShot = 0;
  shooter.shotsFired += 1;
  shooter.shieldLeft = 0;
  shooter.lastShotAt = session.time;

  const origin = { x: shooter.position.x, y: shooter.position.y + eyeHeight(shooter), z: shooter.position.z };
  const bullets = Array.from({ length: config.pellets }, () => fireBullet(session, shooter, origin));
  const hits = bullets.filter((bullet) => bullet.zone);
  if (hits.length) {
    shooter.shotsHit += 1;
    if (shooter.isPlayer) {
      const zone = hits.some((bullet) => bullet.zone === 'head') ? 'head' : 'body';
      session.events.push({ type: 'hit', zone, takedown: hits.some((bullet) => bullet.takedown) });
    }
  }
  session.events.push({ type: 'shot', shooter, config, bullets });

  const { up, side } = config.recoil;
  const steady = 1 - 0.35 * shooter.ads - 0.15 * shooter.crouch;
  shooter.pitch = Math.min(MAX_PITCH, shooter.pitch + up * steady);
  shooter.yaw += (Math.random() * 2 - 1) * side * steady;
  gun.recoilPitch += up * steady * 0.6;
  gun.heat = Math.min(config.spread.max, gun.heat + config.spread.perShot);
}

export function switchWeapon(soldier, index) {
  if (index === soldier.gunIndex || !soldier.guns[index] || !soldier.alive) return;
  soldier.gun.reloadLeft = 0; // switching cancels a reload
  soldier.gunIndex = index;
  soldier.switchLeft = SWITCH_SECONDS;
}

export function updateWeapon(session, soldier, input, dt) {
  const { gun } = soldier;
  const { recoil, spread, aim } = gun.config;

  // Let the view settle back after recoil
  const settle = gun.recoilPitch * (1 - Math.exp(-recoil.recovery * dt));
  gun.recoilPitch -= settle;
  soldier.pitch -= settle;

  soldier.switchLeft = Math.max(0, soldier.switchLeft - dt);
  soldier.mobility = gun.config.mobility;
  const canAim = input.aim && gun.reloadLeft <= 0 && soldier.switchLeft <= 0 && !soldier.sprinting;
  soldier.ads = Math.max(0, Math.min(1, soldier.ads + ((canAim ? 1 : -1) * dt) / aim.seconds));

  gun.sinceShot += dt;
  gun.heat *= Math.exp(-6 * dt);
  gun.kick *= Math.exp(-15 * dt);
  const speed = Math.hypot(soldier.velocity.x, soldier.velocity.z);
  const movement = soldier.grounded ? Math.min(1, speed / 5) * spread.moving : spread.airborne;
  const steadied = 1 - (1 - aim.spread) * soldier.ads;
  const crouched = 1 - 0.25 * soldier.crouch;
  gun.spread = Math.min(spread.max, (spread.base + movement) * steadied * crouched + gun.heat * (0.4 + 0.6 * steadied));

  gun.cooldown = Math.max(-dt, gun.cooldown - dt);
  const pulled = input.fire && (gun.config.auto || !gun.triggerHeld);
  if (gun.reloadLeft > 0) {
    gun.reloadLeft -= dt;
    if (gun.reloadLeft <= 0) finishReload(gun);
    return;
  }
  if (soldier.switchLeft > 0) return;
  if (input.reload || gun.ammo === 0) {
    if (gun.sinceShot > 0.12 && startReload(gun)) {
      session.events.push({ type: 'reload', soldier });
      return;
    }
  }
  if (pulled && gun.ammo === 0 && gun.reserve === 0 && soldier.isPlayer && !gun.triggerHeld) {
    session.events.push({ type: 'empty' });
  }
  if (pulled && gun.ammo > 0 && gun.cooldown <= 0) {
    fire(session, soldier);
    gun.triggerHeld = true;
  }
  if (!input.fire) gun.triggerHeld = false;
}
