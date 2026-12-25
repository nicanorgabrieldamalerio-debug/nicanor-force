import { HEAD_HEIGHT } from '../combat/hitboxes.js';
import { clearLine } from '../physics/collision.js';
import { CROUCH_DROP, WALK_SPEED, eyeHeight } from '../player/playerMovement.js';

// A bot decides what it wants to do and writes it into an "input" object, exactly like a
// human pressing buttons. States:
//   advance  walk between posts, or follow the player when this bot is a companion
//   engage   an enemy is visible: aim, fire in bursts, sidestep
//   hunt     an enemy was visible, heard or shot at us: go and look
//   cover    low health or reloading with an enemy near: break the line of sight

// error = how far the aim wanders (radians), reaction = seconds before the first shot
export const DIFFICULTY = {
  recruit: { reaction: 0.75, error: 0.062, turn: 5, damageRest: 1.5 },
  regular: { reaction: 0.45, error: 0.04, turn: 7, damageRest: 1.15 },
  veteran: { reaction: 0.26, error: 0.024, turn: 10, damageRest: 0.9 },
};

const VIEW_RANGE = 58;
const VIEW_ANGLE = Math.cos((115 / 2) * (Math.PI / 180));
const HEARING_RANGE = 24;
const PREFERRED_RANGE = { carbine: 17, compact: 8, marksman: 30, breacher: 4.5, sidearm: 12 };

const random = (min, max) => min + Math.random() * (max - min);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angleTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

export function createBrain({ difficulty = 'regular', companion = false } = {}) {
  return { skill: DIFFICULTY[difficulty], companion, ...freshState() };
}

function freshState() {
  return {
    state: 'advance',
    input: { forward: 0, right: 0, sprint: false, jump: false, fire: false, aim: false, reload: false, crouch: false },
    path: null, pathIndex: 0, goal: null,
    enemy: null, visibleFor: 0, lastSeen: null, lastSeenAt: -99,
    senseLeft: random(0, 0.15), errorLeft: 0, errorYaw: 0, errorPitch: 0,
    burstLeft: 0, restLeft: 0, strafe: 1, strafeLeft: 0, crouching: false, waitLeft: 0,
    stuckFor: 0, stuckAt: { x: 0, z: 0 }, lookYaw: 0, lookLeft: 0, coverUntil: 0,
  };
}

export function resetBrain(brain) {
  Object.assign(brain, freshState());
}

const eyes = (soldier) => ({ x: soldier.position.x, y: soldier.position.y + eyeHeight(soldier), z: soldier.position.z });
const headOf = (soldier) => ({ x: soldier.position.x, y: soldier.position.y + HEAD_HEIGHT - CROUCH_DROP * soldier.crouch, z: soldier.position.z });
const chestOf = (soldier) => ({ x: soldier.position.x, y: soldier.position.y + 1.25 - CROUCH_DROP * soldier.crouch, z: soldier.position.z });

function canSee(session, bot, other) {
  const distance = flatDistance(bot.position, other.position);
  if (distance > VIEW_RANGE) return false;
  const dx = (other.position.x - bot.position.x) / (distance || 1);
  const dz = (other.position.z - bot.position.z) / (distance || 1);
  const facing = -Math.sin(bot.yaw) * dx - Math.cos(bot.yaw) * dz;
  if (facing < VIEW_ANGLE && distance > 3) return false;
  const from = eyes(bot);
  const { colliders } = session.map;
  return clearLine(from, chestOf(other), colliders) || clearLine(from, headOf(other), colliders);
}

function setGoal(session, bot, point) {
  const { brain } = bot;
  brain.goal = point;
  brain.path = session.navigation.findPath(bot.position, point);
  brain.pathIndex = 0;
  if (!brain.path) brain.goal = null;
}

function sense(session, bot) {
  const { brain } = bot;
  let best = null;
  let bestScore = Infinity;
  for (const other of session.soldiers) {
    if (other.team === bot.team || !other.alive || !canSee(session, bot, other)) continue;
    // Prefer close enemies, whoever is shooting us, and the current target
    let score = flatDistance(bot.position, other.position);
    if (other === brain.enemy) score *= 0.7;
    if (other === bot.lastAttacker) score *= 0.7;
    if (score < bestScore) {
      best = other;
      bestScore = score;
    }
  }
  if (best) {
    if (best !== brain.enemy) brain.visibleFor = 0;
    brain.enemy = best;
    brain.lastSeen = { x: best.position.x, z: best.position.z };
    brain.lastSeenAt = session.time;
    return;
  }
  brain.enemy = null;
  brain.visibleFor = 0;

  // Being shot at, or hearing a loud weapon, gives away a position
  let noise = null;
  if (bot.sinceHurt < 0.4 && bot.lastAttacker?.alive) noise = bot.lastAttacker;
  else {
    noise = session.soldiers.find((other) =>
      other.team !== bot.team && other.alive && session.time - other.lastShotAt < 0.3 &&
      flatDistance(other.position, bot.position) < (other.gun.config.quiet ? HEARING_RANGE / 2 : HEARING_RANGE));
  }
  if (noise && session.time - brain.lastSeenAt > 1.2) {
    brain.lastSeen = { x: noise.position.x + random(-2, 2), z: noise.position.z + random(-2, 2) };
    brain.lastSeenAt = session.time;
    brain.goal = null;
  }
}

function findCover(session, bot, threat) {
  const from = { x: threat.x, y: 1.5, z: threat.z };
  let best = null;
  let bestDistance = Infinity;
  for (let i = 0; i < 14; i += 1) {
    const angle = (i / 14) * Math.PI * 2;
    const radius = 2.5 + (i % 3) * 2;
    const x = bot.position.x + Math.cos(angle) * radius;
    const z = bot.position.z + Math.sin(angle) * radius;
    if (!session.navigation.isOpen(x, z) || clearLine(from, { x, y: 1.1, z }, session.map.colliders)) continue;
    const distance = radius - flatDistance({ x, z }, threat) * 0.15;
    if (distance < bestDistance) {
      best = { x, z };
      bestDistance = distance;
    }
  }
  return best;
}

function chooseAdvanceGoal(session, bot) {
  const { brain } = bot;
  const { player } = session;
  if (brain.companion && player.alive && !session.demo) {
    if (flatDistance(player.position, bot.position) > 7) {
      const side = bot.id % 2 ? 1 : -1;
      return {
        x: player.position.x + Math.sin(player.yaw) * 2.5 + Math.cos(player.yaw) * side * 2.5,
        z: player.position.z + Math.cos(player.yaw) * 2.5 - Math.sin(player.yaw) * side * 2.5,
      };
    }
    return null; // close enough: hold position and watch
  }
  // Usually pick a post ahead, toward the enemy side of the map
  const ahead = bot.team === 0 ? 1 : -1;
  const options = Array.from({ length: 4 }, () => pick(session.map.posts));
  options.sort((a, b) => {
    const value = ([x, z]) => Math.abs(x * ahead - 6) + Math.abs(z - bot.position.z) * 0.3 + (flatDistance({ x, z }, bot.position) < 6 ? 40 : 0);
    return value(a) - value(b);
  });
  const [x, z] = Math.random() < 0.7 ? options[0] : options[1];
  return { x: x + random(-0.7, 0.7), z: z + random(-0.7, 0.7) };
}

// Turns a wanted world direction into forward and right "key presses"
function walk(bot, x, z, amount = 1) {
  const { input } = bot.brain;
  const length = Math.hypot(x, z) || 1;
  const wx = (x / length) * amount;
  const wz = (z / length) * amount;
  input.forward = -wx * Math.sin(bot.yaw) - wz * Math.cos(bot.yaw);
  input.right = wx * Math.cos(bot.yaw) - wz * Math.sin(bot.yaw);
}

function turnToward(bot, yaw, pitch, dt, rate) {
  const step = 1 - Math.exp(-rate * dt);
  bot.yaw += wrapAngle(yaw - bot.yaw) * step;
  bot.pitch += (pitch - bot.pitch) * step;
}

// Walks along the path. Returns the walking direction, or null at the end.
function followPath(bot) {
  const { brain } = bot;
  while (brain.path && brain.pathIndex < brain.path.length) {
    const next = brain.path[brain.pathIndex];
    if (flatDistance(next, bot.position) > 0.45) {
      return { x: next.x - bot.position.x, z: next.z - bot.position.z };
    }
    brain.pathIndex += 1;
  }
  brain.path = null;
  brain.goal = null;
  return null;
}

function aimAndFire(session, bot, dt) {
  const { brain, gun } = bot;
  const { input, skill, enemy } = brain;
  const distance = flatDistance(enemy.position, bot.position);
  brain.visibleFor += dt;

  // The aim wanders, and settles the longer the enemy stays visible
  brain.errorLeft -= dt;
  if (brain.errorLeft <= 0) {
    brain.errorLeft = random(0.2, 0.42);
    const enemySpeed = Math.hypot(enemy.velocity.x, enemy.velocity.z);
    const size = skill.error * (0.5 + 1.3 * Math.exp(-brain.visibleFor * 1.1) + (enemySpeed / WALK_SPEED) * 0.45) + bot.flinch * 0.02;
    const angle = random(0, Math.PI * 2);
    const amount = Math.sqrt(Math.random()) * size;
    brain.errorYaw = Math.cos(angle) * amount;
    brain.errorPitch = Math.sin(angle) * amount * 0.7;
  }
  const from = eyes(bot);
  const { colliders } = session.map;
  const chest = chestOf(enemy);
  const target = clearLine(from, chest, colliders) ? chest : headOf(enemy);
  const yaw = angleTo(bot.position, enemy.position) + brain.errorYaw;
  const pitch = Math.atan2(target.y - from.y, Math.max(0.5, distance)) + brain.errorPitch;
  turnToward(bot, yaw, pitch, dt, skill.turn);

  input.aim = distance > 7 && gun.config.id !== 'breacher';
  const onTarget = Math.abs(wrapAngle(yaw - bot.yaw)) < 0.05 + 0.6 / Math.max(3, distance);
  brain.restLeft -= dt;
  if (brain.visibleFor > skill.reaction && onTarget && brain.restLeft <= 0) {
    if (gun.config.auto) {
      input.fire = true;
      brain.burstLeft -= dt;
      if (brain.burstLeft <= 0) {
        brain.burstLeft = distance > 22 ? random(0.15, 0.35) : random(0.35, 0.8);
        brain.restLeft = random(0.25, 0.55) * skill.damageRest * (distance > 22 ? 1.4 : 1);
      }
    } else {
      // Release the trigger between shots
      input.fire = !gun.triggerHeld;
      if (gun.sinceShot < 0.05) brain.restLeft = random(0.3, 0.6) * skill.damageRest;
    }
  }
}

export function updateBot(session, bot, dt) {
  const { brain, gun } = bot;
  const { input } = brain;
  Object.assign(input, { forward: 0, right: 0, sprint: false, fire: false, aim: false, reload: false, crouch: false, jump: false });

  brain.senseLeft -= dt;
  if (brain.senseLeft <= 0) {
    brain.senseLeft = 0.12 + Math.random() * 0.06;
    sense(session, bot);
  }
  if (brain.enemy && !brain.enemy.alive) brain.enemy = null;
  const remembers = session.time - brain.lastSeenAt < 6;

  // Out of ammo with an enemy close: draw the sidearm
  const primary = bot.guns[0];
  const wantSidearm = primary.ammo === 0 && (primary.reserve === 0 || (brain.enemy && flatDistance(brain.enemy.position, bot.position) < 9)) && bot.guns[1].ammo > 0;
  input.weapon = wantSidearm ? 1 : 0;

  // Choose a state
  const hurt = bot.health < 38 || gun.reloadLeft > 0;
  if (brain.state !== 'cover' && hurt && remembers && brain.lastSeen && session.time > brain.coverUntil) {
    const spot = findCover(session, bot, brain.lastSeen);
    brain.coverUntil = session.time + 4;
    if (spot) {
      brain.state = 'cover';
      setGoal(session, bot, spot);
    }
  }
  if (brain.state === 'cover') {
    const recovered = bot.health > 70 && gun.reloadLeft <= 0;
    if (recovered || session.time > brain.coverUntil + 1.5) brain.state = 'hunt';
  } else if (brain.enemy) brain.state = 'engage';
  else if (remembers && brain.lastSeen) brain.state = 'hunt';
  else brain.state = 'advance';

  let direction = null;
  if (brain.enemy) aimAndFire(session, bot, dt);

  if (brain.state === 'engage') {
    brain.path = null;
    brain.goal = null;
    const distance = flatDistance(brain.enemy.position, bot.position);
    const wanted = PREFERRED_RANGE[gun.config.id];
    brain.strafeLeft -= dt;
    if (brain.strafeLeft <= 0) {
      brain.strafeLeft = random(0.5, 1.3);
      brain.strafe = pick([-1, 1, 1, -1, 0]);
      brain.crouching = distance > 12 && Math.random() < 0.35;
    }
    const tx = (brain.enemy.position.x - bot.position.x) / (distance || 1);
    const tz = (brain.enemy.position.z - bot.position.z) / (distance || 1);
    const approach = distance > wanted * 1.35 ? 0.8 : distance < wanted * 0.5 ? -0.6 : 0;
    const x = -tz * brain.strafe + tx * approach;
    const z = tx * brain.strafe + tz * approach;
    const ahead = { x: bot.position.x + x * 0.9, z: bot.position.z + z * 0.9 };
    if (!session.navigation.isOpen(ahead.x, ahead.z)) brain.strafe *= -1;
    else if (x || z) walk(bot, x, z, 0.85);
    input.crouch = brain.crouching;
  } else {
    if (brain.state === 'hunt' && !brain.goal) {
      if (flatDistance(brain.lastSeen, bot.position) < 2.5) brain.lastSeenAt = -99; // nobody here
      else setGoal(session, bot, brain.lastSeen);
    }
    if (brain.state === 'advance') {
      brain.waitLeft -= dt;
      if (!brain.goal && brain.waitLeft <= 0) {
        const goal = chooseAdvanceGoal(session, bot);
        if (goal) setGoal(session, bot, goal);
        else brain.waitLeft = 0.4;
      }
    }
    direction = followPath(bot);
    if (direction) {
      if (!brain.enemy) turnToward(bot, Math.atan2(-direction.x, -direction.z), 0, dt, 7);
      walk(bot, direction.x, direction.z);
      const farToGo = flatDistance(brain.path.at(-1), bot.position) > 6;
      input.sprint = brain.state === 'cover' || (brain.state === 'advance' && farToGo && input.forward > 0.8);
      brain.waitLeft = random(0.2, 1.4);
    } else {
      // Standing guard: look around
      brain.lookLeft -= dt;
      if (brain.lookLeft <= 0) {
        brain.lookLeft = random(0.8, 2);
        brain.lookYaw = bot.yaw + random(-1.1, 1.1);
      }
      if (!brain.enemy) turnToward(bot, brain.lookYaw, 0, dt, 3);
      input.crouch = brain.state === 'cover';
    }
    if (!brain.enemy && gun.ammo < gun.config.magazineSize * 0.45) input.reload = true;
  }

  // Keep a little space between teammates
  for (const other of session.soldiers) {
    if (other === bot || !other.alive) continue;
    const gap = flatDistance(other.position, bot.position);
    if (gap > 0.95 || gap < 0.001) continue;
    const push = (0.95 - gap) * 1.6;
    const x = ((bot.position.x - other.position.x) / gap) * push;
    const z = ((bot.position.z - other.position.z) / gap) * push;
    input.forward += -x * Math.sin(bot.yaw) - z * Math.cos(bot.yaw);
    input.right += x * Math.cos(bot.yaw) - z * Math.sin(bot.yaw);
  }

  // Wanted to walk but did not get anywhere: choose a new way
  if (direction) {
    brain.stuckFor += dt;
    if (brain.stuckFor > 0.9) {
      if (flatDistance(brain.stuckAt, bot.position) < 0.35) {
        const [x, z] = pick(session.map.posts);
        setGoal(session, bot, { x, z });
        brain.lastSeenAt = -99;
        session.stuckCount = (session.stuckCount ?? 0) + 1;
      }
      brain.stuckFor = 0;
      brain.stuckAt = { x: bot.position.x, z: bot.position.z };
    }
  } else brain.stuckFor = 0;
  return input;
}
