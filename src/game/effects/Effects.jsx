import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { session } from '../session.js';
import { eyeHeight } from '../player/playerMovement.js';
import { paint, toTexture } from '../maps/textures.js';
import { weaponModel } from '../weapons/models/weaponModels.js';
import { viewmodel } from '../weapons/viewmodelState.js';

// Bullet holes, sparks, dust, tracers, muzzle flashes and spent cases.
// Everything uses fixed pools, so firing never creates new objects.
const HOLES = 90;
const SPARKS = 160;
const PUFFS = 60;
const TRACERS = 40;
const FLASHES = 8;
const CASES = 40;

const helper = new THREE.Object3D();
const look = new THREE.Vector3();
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const color = new THREE.Color();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

const pool = (size) => ({ next: 0, items: Array.from({ length: size }, () => ({ life: 0 })) });
function take(list, values) {
  const index = list.next;
  list.next = (index + 1) % list.items.length;
  Object.assign(list.items[index], values);
  return index;
}

export const flashTexture = () => toTexture(paint(128, (ctx) => {
  ctx.translate(64, 64);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 62);
  glow.addColorStop(0, 'rgba(255,250,225,1)');
  glow.addColorStop(0.22, 'rgba(255,206,112,0.9)');
  glow.addColorStop(0.6, 'rgba(255,130,40,0.25)');
  glow.addColorStop(1, 'rgba(255,90,10,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-64, -64, 128, 128);
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  for (let i = 0; i < 12; i += 1) {
    const radius = i % 2 ? 14 : 38 + (i % 3) * 11;
    ctx.lineTo(Math.cos((i / 12) * Math.PI * 2) * radius, Math.sin((i / 12) * Math.PI * 2) * radius);
  }
  ctx.fill();
}));

const softTexture = () => toTexture(paint(64, (ctx) => {
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, 'rgba(255,255,255,0.8)');
  glow.addColorStop(0.5, 'rgba(255,255,255,0.3)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
}));

// Where a soldier's muzzle is in the world
function muzzleOf(shooter, out) {
  const [forward, up] = weaponModel(shooter.gun.config.id).points.muzzle;
  const height = eyeHeight(shooter) - 0.12 + up;
  const reach = forward + 0.3;
  const flat = Math.cos(shooter.pitch) * reach;
  out.set(
    shooter.position.x - Math.sin(shooter.yaw) * flat + Math.cos(shooter.yaw) * 0.08,
    shooter.position.y + height + Math.sin(shooter.pitch) * reach,
    shooter.position.z - Math.cos(shooter.yaw) * flat - Math.sin(shooter.yaw) * 0.08,
  );
  return out;
}

export default function Effects() {
  const camera = useThree((state) => state.camera);
  const holes = useRef();
  const sparks = useRef();
  const puffs = useRef();
  const tracers = useRef();
  const flashes = useRef();
  const cases = useRef();
  const light = useRef();
  const state = useRef({
    matchId: null, hole: 0, sparks: pool(SPARKS), puffs: pool(PUFFS), tracers: pool(TRACERS), flashes: pool(FLASHES), cases: pool(CASES), glow: 0,
  });
  const textures = useMemo(() => ({ flash: flashTexture(), soft: softTexture() }), []);

  useLayoutEffect(() => {
    for (const ref of [holes, sparks, puffs, tracers, flashes, cases]) {
      for (let i = 0; i < ref.current.count; i += 1) ref.current.setMatrixAt(i, HIDDEN);
      ref.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  const impact = (s, bullet, nearby) => {
    const { end, normal, soldier } = bullet;
    if (normal) {
      const [nx, ny, nz] = normal;
      helper.position.set(end.x + nx * 0.01, end.y + ny * 0.01, end.z + nz * 0.01);
      helper.lookAt(look.copy(helper.position).add({ x: nx, y: ny, z: nz }));
      helper.scale.setScalar(0.8 + Math.random() * 0.5);
      helper.updateMatrix();
      holes.current.setMatrixAt(s.hole, helper.matrix);
      holes.current.instanceMatrix.needsUpdate = true;
      s.hole = (s.hole + 1) % HOLES;
      if (!nearby) return;
      for (let i = 0; i < 2; i += 1) {
        take(s.puffs, { life: 0.7, total: 0.7, x: end.x, y: end.y, z: end.z, vx: nx * 0.7 + (Math.random() - 0.5) * 0.4, vy: ny * 0.6 + 0.35, vz: nz * 0.7 + (Math.random() - 0.5) * 0.4, size: 0.1, grow: 0.65, shade: '#a29b8e' });
      }
    }
    if (!nearby) return;
    const count = soldier ? 5 : 6;
    const [nx, ny, nz] = normal ?? [0, 0.3, 0];
    for (let i = 0; i < count; i += 1) {
      const scatter = () => (Math.random() - 0.5) * (soldier ? 2 : 4.5);
      take(s.sparks, {
        life: 0.16 + Math.random() * 0.24, x: end.x, y: end.y, z: end.z,
        vx: nx * 2.6 + scatter(), vy: ny * 2.6 + scatter() + 0.9, vz: nz * 2.6 + scatter(), shade: soldier ? '#8d8577' : '#ffc56b',
      });
    }
    if (soldier) take(s.puffs, { life: 0.35, total: 0.35, x: end.x, y: end.y, z: end.z, vx: 0, vy: 0.25, vz: 0, size: 0.09, grow: 0.7, shade: '#7d7466' });
  };

  useFrame((_, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    if (s.matchId !== session.matchId) {
      s.matchId = session.matchId;
      for (let i = 0; i < HOLES; i += 1) holes.current.setMatrixAt(i, HIDDEN);
      holes.current.instanceMatrix.needsUpdate = true;
    }

    for (const event of session.frameEvents ?? []) {
      if (event.type !== 'shot') continue;
      const { shooter, bullets, config } = event;
      const firstPerson = shooter.isPlayer && !session.thirdPerson;
      if (firstPerson) a.copy(viewmodel.muzzle);
      else muzzleOf(shooter, a);
      const distance = camera.position.distanceTo(a);
      if (!firstPerson) {
        take(s.flashes, { life: 0.045, x: a.x, y: a.y, z: a.z, size: (config.quiet ? 0.2 : 0.42) * (0.8 + Math.random() * 0.4), spin: Math.random() * 3 });
      }
      if (distance < 14 && !config.quiet) {
        light.current.position.copy(a);
        s.glow = 1;
      }
      for (const [index, bullet] of bullets.entries()) {
        b.copy(bullet.end);
        impact(s, bullet, camera.position.distanceTo(b) < 40);
        const length = a.distanceTo(b);
        if (length > 4 && (index < 3) && (config.pellets > 1 || Math.random() < 0.7)) {
          take(s.tracers, { life: 1, x: a.x, y: a.y, z: a.z, dx: (b.x - a.x) / length, dy: (b.y - a.y) / length, dz: (b.z - a.z) / length, travelled: firstPerson ? 4 : 0, length });
        }
      }
      if (distance < 12 && !config.pump) {
        const right = Math.cos(shooter.yaw);
        const back = Math.sin(shooter.yaw);
        const origin = firstPerson ? viewmodel.eject : a;
        const pull = firstPerson ? 0 : 0.5;
        take(s.cases, {
          life: 1.6, x: origin.x + back * pull, y: origin.y, z: origin.z + right * pull, spin: Math.random() * 6,
          vx: right * (1.4 + Math.random()) + shooter.velocity.x, vy: 1.4 + Math.random() * 0.8, vz: -back * (1.4 + Math.random()) + shooter.velocity.z,
        });
      }
    }

    s.sparks.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.life -= dt;
      if (item.life <= 0) sparks.current.setMatrixAt(i, HIDDEN);
      else {
        item.vy -= 9.8 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        helper.position.set(item.x, item.y, item.z);
        helper.lookAt(look.set(item.x + item.vx, item.y + item.vy, item.z + item.vz));
        const size = Math.min(1, item.life * 7);
        helper.scale.set(size, size, 1 + Math.hypot(item.vx, item.vy, item.vz) * 0.5);
        helper.updateMatrix();
        sparks.current.setMatrixAt(i, helper.matrix);
        sparks.current.setColorAt(i, color.set(item.shade));
        sparks.current.instanceColor.needsUpdate = true;
      }
      sparks.current.instanceMatrix.needsUpdate = true;
    });

    s.puffs.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.life -= dt;
      const left = Math.max(0, item.life / item.total);
      if (left === 0) puffs.current.setMatrixAt(i, HIDDEN);
      else {
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        item.size += item.grow * dt;
        helper.position.set(item.x, item.y, item.z);
        helper.quaternion.copy(camera.quaternion);
        // Shrinks at the end instead of fading, because all puffs share one opacity
        helper.scale.setScalar(item.size * Math.min(1, left * 2.5));
        helper.updateMatrix();
        puffs.current.setMatrixAt(i, helper.matrix);
        puffs.current.setColorAt(i, color.set(item.shade));
        puffs.current.instanceColor.needsUpdate = true;
      }
      puffs.current.instanceMatrix.needsUpdate = true;
    });

    s.tracers.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.travelled += 230 * dt;
      const tail = 3.2;
      if (item.travelled > item.length) {
        item.life = 0;
        tracers.current.setMatrixAt(i, HIDDEN);
      } else {
        const middle = Math.min(item.length - tail / 2, item.travelled + tail / 2);
        helper.position.set(item.x + item.dx * middle, item.y + item.dy * middle, item.z + item.dz * middle);
        helper.lookAt(look.set(item.x + item.dx * 999, item.y + item.dy * 999, item.z + item.dz * 999));
        helper.scale.set(1, 1, Math.min(tail, item.length));
        helper.updateMatrix();
        tracers.current.setMatrixAt(i, helper.matrix);
      }
      tracers.current.instanceMatrix.needsUpdate = true;
    });

    s.flashes.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.life -= dt;
      if (item.life <= 0) flashes.current.setMatrixAt(i, HIDDEN);
      else {
        helper.position.set(item.x, item.y, item.z);
        helper.quaternion.copy(camera.quaternion);
        helper.rotateZ(item.spin);
        helper.scale.setScalar(item.size);
        helper.updateMatrix();
        flashes.current.setMatrixAt(i, helper.matrix);
      }
      flashes.current.instanceMatrix.needsUpdate = true;
    });

    s.cases.items.forEach((item, i) => {
      if (item.life <= 0) return;
      item.life -= dt;
      if (item.life <= 0) cases.current.setMatrixAt(i, HIDDEN);
      else {
        item.vy -= 9.8 * dt;
        item.x += item.vx * dt;
        item.y += item.vy * dt;
        item.z += item.vz * dt;
        if (item.y < 0.01 && item.vy < 0) {
          item.y = 0.01;
          item.vy *= -0.3;
          item.vx *= 0.5;
          item.vz *= 0.5;
        }
        item.spin += dt * 16 * Math.min(1, Math.abs(item.vy) + 0.1);
        helper.position.set(item.x, item.y, item.z);
        helper.rotation.set(item.spin, item.spin * 0.7, 0);
        helper.scale.setScalar(1);
        helper.updateMatrix();
        cases.current.setMatrixAt(i, helper.matrix);
      }
      cases.current.instanceMatrix.needsUpdate = true;
    });

    s.glow *= Math.exp(-28 * dt);
    light.current.intensity = s.glow * 26;
  });

  const instanced = (ref, count, renderOrder = 0) => ({ ref, args: [null, null, count], frustumCulled: false, renderOrder });
  return (
    <>
      <pointLight ref={light} color="#ffb765" intensity={0} distance={9} />
      <instancedMesh {...instanced(holes, HOLES)}>
        <circleGeometry args={[0.034, 10]} />
        <meshStandardMaterial color="#12100d" roughness={1} polygonOffset polygonOffsetFactor={-2} />
      </instancedMesh>
      <instancedMesh {...instanced(sparks, SPARKS)}>
        <boxGeometry args={[0.013, 0.013, 0.05]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <instancedMesh {...instanced(puffs, PUFFS, 4)}>
        <planeGeometry />
        <meshBasicMaterial map={textures.soft} transparent opacity={0.4} depthWrite={false} />
      </instancedMesh>
      <instancedMesh {...instanced(tracers, TRACERS, 5)}>
        <boxGeometry args={[0.012, 0.012, 1]} />
        <meshBasicMaterial color={[2.4, 1.7, 0.8]} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh {...instanced(flashes, FLASHES, 5)}>
        <planeGeometry />
        <meshBasicMaterial map={textures.flash} color={[2.5, 2.2, 1.8]} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
      <instancedMesh {...instanced(cases, CASES)}>
        <cylinderGeometry args={[0.005, 0.005, 0.03, 6]} />
        <meshStandardMaterial color="#c99a4b" metalness={1} roughness={0.3} />
      </instancedMesh>
    </>
  );
}
