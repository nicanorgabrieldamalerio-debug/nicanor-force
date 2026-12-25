import * as THREE from 'three';
import { CROUCH_DROP } from '../player/playerMovement.js';

// Animates one soldier. Nothing here is a recorded clip: feet are planted on the ground at the
// real walking speed, and both hands are pulled to the weapon, so aiming, reloading, strafing
// and falling blend in any combination.
// The model faces -z. Bones have no rotation at rest, which keeps the maths simple.

const REST = {
  hips: [null, 0, 0.98, 0], spine: ['hips', 0, 1.1, 0], chest: ['spine', 0, 1.27, 0], neck: ['chest', 0, 1.5, 0.01], head: ['neck', 0, 1.59, 0],
};
for (const [side, x] of [['L', -1], ['R', 1]]) {
  REST[`arm${side}`] = ['chest', 0.205 * x, 1.45, 0];
  REST[`fore${side}`] = [`arm${side}`, 0.386 * x, 1.228, 0];
  REST[`hand${side}`] = [`fore${side}`, 0.553 * x, 1.029, 0];
  REST[`thigh${side}`] = ['hips', 0.098 * x, 0.93, 0];
  REST[`shin${side}`] = [`thigh${side}`, 0.113 * x, 0.51, -0.01];
  REST[`foot${side}`] = [`shin${side}`, 0.12 * x, 0.09, 0.015];
}
const at = Object.fromEntries(Object.entries(REST).map(([name, [, x, y, z]]) => [name, new THREE.Vector3(x, y, z)]));
const offset = Object.fromEntries(Object.entries(REST).map(([name, [parent]]) => [name, parent ? at[name].clone().sub(at[parent]) : at[name].clone()]));
const span = (a, b) => at[b].clone().sub(at[a]);

const { damp, clamp, lerp, smoothstep } = THREE.MathUtils;
const v = () => new THREE.Vector3();
const q = () => new THREE.Quaternion();
const euler = new THREE.Euler();
const turn = (target, pitch, yaw, roll = 0) => target.setFromEuler(euler.set(pitch, yaw, roll, 'YXZ'));

const basis = new THREE.Matrix4();
const side = v();
const flat = v();
// The rotation that points "forward" along one direction with the palm facing another
function frame(target, forward, palm) {
  flat.copy(palm).addScaledVector(forward, -palm.dot(forward)).normalize();
  side.crossVectors(forward, flat);
  return target.setFromRotationMatrix(basis.makeBasis(forward, flat, side));
}
const REST_HAND = {
  R: frame(q(), new THREE.Vector3(0.643, -0.766, 0).normalize(), new THREE.Vector3(-0.766, -0.643, 0)).invert(),
  L: frame(q(), new THREE.Vector3(-0.643, -0.766, 0).normalize(), new THREE.Vector3(0.766, -0.643, 0)).invert(),
};
// How each hand sits on the weapon, in the weapon's own space
const HOLD = {
  R: { wrist: new THREE.Vector3(0.024, -0.082, 0.062), forward: new THREE.Vector3(-0.22, 0.32, -0.92).normalize(), palm: new THREE.Vector3(-1, 0, 0) },
  L: { wrist: new THREE.Vector3(-0.02, -0.062, 0.055), forward: new THREE.Vector3(0.24, 0.3, -0.92).normalize(), palm: new THREE.Vector3(0.25, 1, 0) },
};

const limb = { reach: v(), pole: v(), joint: v(), dir: v() };
// Two-bone reach: returns the elbow or knee position between "from" and "to"
function bend(from, to, upper, lower, pole, out) {
  limb.reach.subVectors(to, from);
  const distance = clamp(limb.reach.length(), 0.05, (upper + lower) * 0.998);
  limb.reach.normalize();
  to.copy(from).addScaledVector(limb.reach, distance);
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const out2 = Math.sqrt(Math.max(0, upper * upper - along * along));
  limb.pole.copy(pole).addScaledVector(limb.reach, -pole.dot(limb.reach)).normalize();
  return out.copy(from).addScaledVector(limb.reach, along).addScaledVector(limb.pole, out2);
}

export class SoldierRig {
  constructor(bones) {
    this.bones = bones;
    this.world = {};
    this.place = {};
    for (const name of Object.keys(REST)) {
      this.world[name] = q();
      this.place[name] = v();
    }
    this.lengths = {
      arm: span('armR', 'foreR').length(), fore: span('foreR', 'handR').length(),
      thigh: span('thighR', 'shinR').length(), shin: span('shinR', 'footR').length(),
    };
    this.direction = {};
    for (const s of ['L', 'R']) {
      this.direction[`arm${s}`] = span(`arm${s}`, `fore${s}`).normalize();
      this.direction[`fore${s}`] = span(`fore${s}`, `hand${s}`).normalize();
      this.direction[`thigh${s}`] = span(`thigh${s}`, `shin${s}`).normalize();
      this.direction[`shin${s}`] = span(`shin${s}`, `foot${s}`).normalize();
    }
    this.gunPosition = new THREE.Vector3(0.1, 1.2, -0.28);
    this.gunRotation = q();
    this.reset();
    this.tmp = { a: v(), b: v(), c: v(), d: v(), qa: q(), qb: q(), qc: q() };
  }

  reset() {
    this.stride = Math.random();
    this.ready = 0;
    this.sprint = 0;
    this.moveX = 0;
    this.moveZ = 0;
    this.breath = Math.random() * 6;
    this.phase = 0;
  }

  // Sets a bone's rotation in model space, and works out where the bone sits
  set(name, rotation) {
    const parent = REST[name][0];
    this.world[name].copy(rotation);
    const { bones } = this;
    if (!parent) {
      bones[name].quaternion.copy(rotation);
      return;
    }
    this.place[name].copy(offset[name]).applyQuaternion(this.world[parent]).add(this.place[parent]);
    bones[name].quaternion.copy(this.world[parent]).invert().multiply(rotation);
  }

  locate(name) {
    const parent = REST[name][0];
    return this.place[name].copy(offset[name]).applyQuaternion(this.world[parent]).add(this.place[parent]);
  }

  limb(upper, lower, end, target, pole, lengths, endRotation) {
    const { a, b, qa } = this.tmp;
    const from = this.locate(upper);
    bend(from, target, lengths[0], lengths[1], pole, a);
    this.set(upper, qa.setFromUnitVectors(this.direction[upper], b.subVectors(a, from).normalize()));
    this.set(lower, qa.setFromUnitVectors(this.direction[lower], b.subVectors(target, a).normalize()));
    this.set(end, endRotation);
  }

  // points = the weapon's hand positions, in metres from its grip. deadFor = seconds since death, or -1
  update(soldier, points, engaged, deadFor, dt) {
    const { a, c, d, qa, qb, qc } = this.tmp;
    const { sin, cos, abs, PI } = Math;
    const dead = deadFor >= 0;
    const collapse = dead ? smoothstep(deadFor, 0, 0.55) : 0;

    // Movement relative to the way the soldier faces
    const { velocity, yaw } = soldier;
    const localX = velocity.x * cos(yaw) - velocity.z * sin(yaw);
    const localZ = velocity.x * sin(yaw) + velocity.z * cos(yaw);
    this.moveX = damp(this.moveX, dead ? 0 : localX, 11, dt);
    this.moveZ = damp(this.moveZ, dead ? 0 : localZ, 11, dt);
    const speed = Math.hypot(this.moveX, this.moveZ);
    const moving = smoothstep(speed, 0.15, 1.1);
    const run = smoothstep(speed, 3.6, 6.4);
    this.sprint = damp(this.sprint, soldier.sprinting && !dead ? 1 : 0, 9, dt);
    this.ready = damp(this.ready, engaged && !dead ? 1 : 0, 9, dt);
    this.breath += dt;
    // Sideways steps are shorter, so the legs never do the splits
    const sideways = speed > 0.1 ? abs(this.moveX) / speed : 0;
    const strideLength = lerp(1.15, 2.5, smoothstep(speed, 1, 6.8)) * (1 - sideways * 0.42);
    this.stride = (this.stride + (dt * speed) / strideLength) % 1;

    const crouch = soldier.crouch * (1 - collapse);
    const airborne = soldier.grounded || dead ? 0 : 1;
    const bounce = abs(sin(this.stride * PI * 2)) * lerp(0.022, 0.055, run) * moving;
    const kneel = crouch * (CROUCH_DROP - 0.02) + collapse * 0.12 + sin(clamp(deadFor, 0, 0.6) / 0.6 * PI) * (dead ? 0.3 : 0);

    // Hips
    const hips = this.place.hips;
    hips.copy(at.hips);
    hips.y -= kneel + 0.03 + run * 0.035 - bounce;
    hips.x += sin(this.stride * PI * 2) * 0.018 * moving;
    this.bones.hips.position.copy(hips);
    const sway = sin(this.stride * PI * 2);
    turn(qa, -0.05 * moving - run * 0.1 - crouch * 0.12, sway * 0.09 * moving - this.moveX * 0.035 * (1 - run), -this.moveX * 0.012);
    this.set('hips', qa);

    // Torso: bladed toward the target when ready
    const pitch = dead ? 0 : soldier.pitch;
    const { ready, sprint } = this;
    const flinch = soldier.flinch * 0.16;
    const breathing = sin(this.breath * 1.7) * 0.012;
    turn(qa, -0.09 - run * 0.16 - crouch * 0.2 + pitch * 0.2 + flinch * 0.5, -0.1 * ready - sway * 0.06 * moving);
    this.set('spine', qa);
    turn(qa, -0.12 - run * 0.14 - crouch * 0.18 + pitch * 0.45 * ready + breathing + flinch, -0.3 * ready - sway * 0.1 * moving - sprint * 0.1);
    this.set('chest', qa);
    turn(qa, -0.08 + pitch * 0.5, 0);
    this.set('neck', qa);
    turn(qa, dead ? 0.25 : -0.05 * ready + pitch * 0.85, dead ? 0.5 : -0.04 * ready, -0.16 * ready);
    this.set('head', qa);

    // Weapon position: low ready, aiming, or across the chest while sprinting
    const reloadTime = soldier.gun.config.reloadSeconds;
    const reload = soldier.gun.reloadLeft > 0 ? 1 - soldier.gun.reloadLeft / reloadTime : -1;
    const reloading = reload >= 0 ? sin(clamp(reload * 1.15, 0, 1) * PI) ** 0.5 : 0;
    const aiming = ready * (1 - sprint) * (1 - reloading * 0.6);
    const lower = hips.y - at.hips.y;
    const kick = soldier.gun.kick;
    turn(qa, -0.62, 0.42, 0.1); // low ready
    turn(qb, 0.55, 0.95, -0.35); // sprinting
    qa.slerp(qb, sprint);
    turn(qb, pitch + kick * 0.05 + reloading * 0.15, reloading * 0.25, -reloading * 0.35);
    this.gunRotation.copy(qa).slerp(qb, aiming);
    const target = a.set(lerp(0.1, 0.07, sprint), lerp(1.2, 1.21, sprint), lerp(-0.29, -0.25, sprint));
    target.y += breathing * 0.6 + sway * 0.012 * moving;
    // Aiming swings the weapon around the shoulder
    c.set(0.075, 0.075 - reloading * 0.1, (points.stock ? -0.3 : -0.42) + kick * 0.035).applyQuaternion(qc.setFromEuler(euler.set(pitch, 0, 0)));
    c.y += 1.45;
    target.lerp(c, aiming);
    target.y += lower;
    target.z += lower * 0.12 - run * 0.1 - crouch * 0.12;
    this.gunPosition.copy(target);

    for (const s of ['R', 'L']) {
      const x = s === 'R' ? 1 : -1;
      const hold = HOLD[s];
      // Hand target in model space
      c.copy(hold.wrist);
      if (s === 'L') {
        const [u, height] = points.support;
        c.y += height;
        c.z -= u;
        if (reload >= 0) {
          // To the magazine, down to a pouch, back up with a fresh one
          const [mu, mv] = points.magHold;
          d.set(-0.03, mv - 0.03, -mu + 0.03);
          c.lerp(d, smoothstep(reload, 0.03, 0.16) * (1 - smoothstep(reload, 0.72, 0.86)));
        }
      }
      c.applyQuaternion(this.gunRotation).add(this.gunPosition);
      if (s === 'L' && reload >= 0) {
        d.set(-0.16, 1.08 + lower, -0.17);
        c.lerp(d, smoothstep(reload, 0.2, 0.36) * (1 - smoothstep(reload, 0.44, 0.62)));
      }
      frame(qb, hold.forward, hold.palm).multiply(REST_HAND[s]).premultiply(this.gunRotation);
      if (collapse > 0) {
        // Let go of the weapon
        d.set(x * 0.52, 1.18 + (s === 'L' ? 0.18 : -0.05), -0.12).add(hips).sub(at.hips);
        c.lerp(d, collapse);
        qb.slerp(this.world.chest, collapse);
      }
      d.set(x * 0.6, -1, s === 'R' ? 0.35 : 0.05);
      this.limb(`arm${s}`, `fore${s}`, `hand${s}`, c, d, [this.lengths.arm, this.lengths.fore], qb);

      // Feet: planted while standing on them, lifted in an arc while they swing forward
      const cycle = (this.stride + (s === 'R' ? 0.5 : 0)) % 1;
      const planted = lerp(0.6, 0.38, run);
      const half = (strideLength * planted) / 2;
      let step;
      let lift = 0;
      let roll = 0;
      if (cycle < planted) {
        step = lerp(half, -half, cycle / planted);
        roll = -smoothstep(cycle / planted, 0.7, 1) * 0.5;
      } else {
        const swing = (cycle - planted) / (1 - planted);
        step = lerp(-half, half, swing * swing * (3 - 2 * swing));
        lift = sin(swing * PI) * lerp(0.1, 0.3, run);
        roll = lerp(-0.7, 0.25, swing) * (0.6 + run * 0.6);
      }
      const inverse = speed > 0.01 ? moving / speed : 0;
      const stance = (1 - moving) * (0.4 + ready * 0.6);
      c.set(
        x * lerp(0.13, 0.095, run) + this.moveX * inverse * step,
        at.footR.y + lift * moving + airborne * 0.16,
        at.footR.z + this.moveZ * inverse * step - x * -0.13 * stance - crouch * (s === 'L' ? 0.12 : -0.2) - airborne * 0.05,
      );
      const heel = crouch * (s === 'R' ? 0.6 : 0) * (1 - moving);
      c.y += heel * 0.09;
      if (collapse > 0) c.x += x * 0.09 * collapse;
      c.y += collapse * (s === 'L' ? 0.02 : 0.1);
      d.set(x * (0.12 + collapse * 0.6), 0, -1);
      turn(qb, roll * moving - heel - airborne * 0.4 - collapse * 0.4, -x * 0.12);
      this.limb(`thigh${s}`, `shin${s}`, `foot${s}`, c, d, [this.lengths.thigh, this.lengths.shin], qb);
    }

    // Footstep timing, for sound
    const previous = this.phase;
    this.phase = this.stride;
    this.stepped = moving > 0.6 && !airborne && (previous > this.phase || (previous < 0.5 && this.phase >= 0.5));
  }
}
