import { use, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { playStep } from '../audio/sound.js';
import { flashTexture } from '../effects/Effects.jsx';
import { followLight, loadModel, loadTexture, withProbeLight } from '../maps/assets.js';
import { sampleLight } from '../maps/mapLight.js';
import { session } from '../session.js';
import { useGameStore } from '../../stores/gameStore.js';
import { createWeaponMesh } from './models/weaponMaterials.js';
import { weaponModel } from './models/weaponModels.js';
import { viewmodel } from './viewmodelState.js';
import { WEAPONS } from './weaponConfig.js';
import { SWITCH_SECONDS } from './weaponSystem.js';

const arms = Promise.all([loadModel('arm_right'), loadModel('arm_left')]);
const armTextures = Promise.all([loadTexture('uniform_nf'), loadTexture('cloth_n', { color: false })]);

// The weapon and arms are modelled in real metres, then shrunk toward the camera. They look the
// same size on screen, but stay inside the player's own collision box, so they never poke
// through walls.
const SCALE = 0.3;
const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;
const rise = (t, from, to) => smoothstep(t, from, to);
const between = (t, a, b, c, d) => rise(t, a, b) * (1 - rise(t, c, d));

const HIP = { rifle: [0.125, -0.165, -0.3], pistol: [0.1, -0.135, -0.43] };
const target = new THREE.Vector3();
const aimed = new THREE.Vector3();

function armMesh(scene, materials) {
  const root = scene.clone();
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.material = materials[object.material.name];
    object.frustumCulled = false;
  });
  return root;
}

export default function Viewmodel() {
  const camera = useThree((state) => state.camera);
  const [right, left] = use(arms);
  const [camo, folds] = use(armTextures);
  const root = useRef();
  const gun = useRef();
  const flash = useRef();
  const light = useRef(new THREE.Vector3(1, 1, 1));
  const motion = useRef({ stride: 0, sway: 0, sprint: 0, lagX: 0, lagY: 0, yaw: 0, pitch: 0, air: 0, half: 0, scoped: false });

  const rigs = useMemo(() => {
    const grip = folds.clone();
    grip.repeat.set(1.5, 1.5);
    const materials = {
      glove: withProbeLight(new THREE.MeshStandardMaterial({ color: '#6a6f73', vertexColors: true, roughness: 0.82, normalMap: grip, normalScale: new THREE.Vector2(0.7, 0.7) })),
      sleeve: withProbeLight(new THREE.MeshStandardMaterial({ map: camo, vertexColors: true, roughness: 0.95, normalMap: folds, normalScale: new THREE.Vector2(1.2, 1.2) })),
    };
    return Object.fromEntries(Object.keys(WEAPONS).map((id) => {
      const model = weaponModel(id);
      const mesh = createWeaponMesh(model);
      mesh.root.traverse((object) => { object.frustumCulled = false; });
      const rightArm = armMesh(right, materials);
      const leftArm = armMesh(left, materials);
      const group = new THREE.Group();
      group.add(mesh.root, rightArm, leftArm);
      group.visible = false;
      followLight(group, light.current);
      return [id, { group, nodes: mesh.nodes, leftArm, points: model.points }];
    }));
  }, [right, left, camo, folds]);
  const flashMap = useMemo(flashTexture, []);

  // Priority -1 runs after GameLoop (-2) has moved the camera, and before drawing.
  useFrame((_, delta) => {
    const { phase } = useGameStore.getState();
    const { player } = session;
    const shown = (phase === 'playing' || phase === 'paused') && player.alive && !session.demo && !session.thirdPerson;
    root.current.visible = shown;
    if (!shown) return;
    root.current.position.copy(camera.position);
    root.current.quaternion.copy(camera.quaternion);
    if (phase !== 'playing') return;

    const dt = Math.min(delta, 0.05);
    sampleLight(player.position.x, player.position.z, light.current);
    const m = motion.current;
    const { gun: weapon, ads } = player;
    const { config } = weapon;
    // Halfway through a switch the old weapon has gone down and the new one comes up
    const lowering = player.switchLeft > SWITCH_SECONDS / 2;
    const id = lowering ? player.guns[1 - player.gunIndex].config.id : config.id;
    for (const [key, rig] of Object.entries(rigs)) rig.group.visible = key === id;
    const { nodes, leftArm, points } = rigs[id];

    // Movement
    const speed = Math.hypot(player.velocity.x, player.velocity.z);
    m.stride += speed * dt * (player.sprinting ? 1.45 : 1.8);
    m.sway = damp(m.sway, player.grounded ? clamp(speed / 4.4, 0, 1.5) : 0, 8, dt);
    m.sprint = damp(m.sprint, player.sprinting ? 1 : 0, 9, dt);
    m.air = damp(m.air, player.grounded ? 0 : clamp(-player.velocity.y * 0.09, -0.4, 0.5), 9, dt);
    const half = Math.floor(m.stride / Math.PI);
    if (half !== m.half && player.grounded && speed > 1.5) playStep(player.position, player.sprinting, camera, true);
    m.half = half;
    // The weapon lags a little behind quick turns
    const turnX = Math.atan2(Math.sin(player.yaw - m.yaw), Math.cos(player.yaw - m.yaw));
    m.lagX = damp(m.lagX, clamp((turnX / Math.max(dt, 0.001)) * 0.012, -0.09, 0.09), 12, dt);
    m.lagY = damp(m.lagY, clamp(((player.pitch - m.pitch) / Math.max(dt, 0.001)) * 0.01, -0.07, 0.07), 12, dt);
    m.yaw = player.yaw;
    m.pitch = player.pitch;

    const now = session.time;
    const loose = 1 - ads * 0.88;
    const walkX = Math.sin(m.stride) * 0.011 * m.sway * loose;
    const walkY = -Math.abs(Math.cos(m.stride)) * 0.012 * m.sway * loose + Math.sin(now * 1.6) * 0.0022 * loose;

    // Position: from the hip to the sight line
    const pistol = !points.stock;
    target.fromArray(pistol ? HIP.pistol : HIP.rifle);
    const [sightU, sightV] = points.sight;
    aimed.set(0, -sightV, -(config.scope ? 0.1 : pistol ? 0.36 : 0.19) - Math.max(0, -sightU) + (pistol ? 0 : 0.06));
    const e = ads * ads * (3 - 2 * ads);
    target.lerp(aimed, e);
    target.x += walkX + m.lagX * 0.22 * loose;
    target.y += walkY + m.lagY * 0.2 * loose - m.air * 0.12 * loose;

    // Reload, 0 to 1
    const p = weapon.reloadLeft > 0 && !lowering ? 1 - weapon.reloadLeft / config.reloadSeconds : -1;
    const shells = config.reloadBy === 'shells';
    const tilt = p >= 0 ? between(p, 0, 0.14, 0.86, 1) : 0;
    const seat = p >= 0 && !shells ? between(p, 0.52, 0.56, 0.57, 0.66) : 0; // magazine clicks home
    const pull = p >= 0 && !shells ? between(p, 0.76, 0.82, 0.83, 0.87) : 0; // bolt or slide pulled back

    const switching = player.switchLeft > 0 ? 1 - Math.abs(player.switchLeft / SWITCH_SECONDS - 0.5) * 2 : 0;
    const away = switching ** 1.3 || 0;
    const { kick } = weapon;
    const push = config.pump ? 0.09 : pistol ? 0.03 : 0.036;

    gun.current.position.copy(target);
    gun.current.position.x += -m.sprint * 0.04 - tilt * 0.02;
    gun.current.position.y += -m.sprint * 0.035 + tilt * 0.015 + seat * 0.012 - away * 0.32;
    gun.current.position.z += kick * push * (1 - e * 0.35) + tilt * 0.02;
    gun.current.rotation.set(
      kick * (pistol ? 0.13 : 0.035) * (1 - e * 0.6) - m.sprint * 0.22 + tilt * 0.2 + seat * 0.04 - away * 0.7 + m.lagY * 0.5 * loose - pull * 0.03,
      m.sprint * 0.75 + tilt * 0.22 + m.lagX * 0.7 * loose,
      tilt * (shells ? 0.75 : -0.35) + m.sprint * 0.12 + m.lagX * 1.1 * loose + Math.sin(m.stride) * 0.012 * m.sway * loose,
    );

    // Left hand and moving parts
    const [supportU, supportV] = points.support;
    const [magU, magV] = points.magHold;
    const [chargeU, chargeV] = points.charge;
    const hand = leftArm.position.set(0, supportV, -supportU);
    let handRoll = pistol ? -0.5 : 0;
    let handPitch = 0;
    nodes.mag.visible = !shells;
    nodes.mag.position.set(0, 0, 0);
    nodes.mag.rotation.set(0, 0, 0);
    if (p >= 0 && shells) {
      // Five shells, one after another, from below into the port
      const cycle = clamp((p - 0.14) / 0.66, 0, 0.999) * 5;
      const c = cycle % 1;
      const engaged = between(p, 0.04, 0.14, 0.82, 0.94);
      const lift = p < 0.14 || p > 0.8 ? 0 : between(c, 0.05, 0.5, 0.62, 0.95);
      aimed.set(-0.015, lerp(-0.26, magV - 0.02, lift), -magU + lerp(0.08, 0, lift));
      hand.lerp(aimed, engaged);
      nodes.mag.visible = engaged > 0.5 && c < 0.62;
      nodes.mag.position.set(-0.01, hand.y - (magV - 0.02), hand.z + magU);
      handPitch = 0.5 * engaged;
    } else if (p >= 0) {
      const out = between(p, 0.16, 0.32, 0.38, 0.53) * points.magTravel; // the magazine drops out and a new one comes in
      nodes.mag.position.set(-out * 0.25, -out, out * 0.32);
      nodes.mag.rotation.set(out * 1.1, 0, out * 0.7);
      nodes.mag.visible = !(p > 0.33 && p < 0.37);
      aimed.set(-0.004 - out * 0.25, magV + 0.012 - out, -magU + out * 0.36);
      hand.lerp(aimed, between(p, 0.03, 0.14, 0.62, 0.72));
      // Then a slap on the bolt release. The sidearm's slide is released by the thumb instead.
      if (!pistol) {
        aimed.set(-0.024 + pull * 0.008, chargeV, -chargeU);
        const reach = between(p, 0.64, 0.75, 0.85, 0.96);
        hand.lerp(aimed, reach);
        handRoll = -0.62 * reach;
      }
    }
    leftArm.rotation.set(handPitch, 0, handRoll);
    if (pistol && p < 0) leftArm.position.x = -0.012;

    const cycleBack = clamp(1 - weapon.sinceShot / 0.075, 0, 1);
    if (nodes.bolt) nodes.bolt.position.z = Math.max(cycleBack * 0.035, pull * 0.05);
    if (nodes.slide) nodes.slide.position.z = Math.max(cycleBack * 0.034, pull * 0.032, weapon.ammo === 0 && p < 0.84 ? 0.034 : 0);
    if (nodes.pump) {
      const rack = p >= 0 ? between(p, 0.85, 0.89, 0.91, 0.96) : between(weapon.sinceShot, 0.2, 0.32, 0.36, 0.5);
      nodes.pump.position.z = rack * 0.085;
      if (p < 0 || p > 0.93) hand.z += rack * 0.085;
      gun.current.rotation.x += rack * 0.05;
      gun.current.rotation.z += rack * 0.05;
    }

    // Looking through a scope: the interface draws the scope view, so hide the model
    const scoped = config.scope && ads > 0.92;
    if (scoped !== m.scoped) {
      m.scoped = scoped;
      useGameStore.setState({ scoped });
    }
    gun.current.visible = !scoped;

    // Muzzle flash
    const [muzzleU, muzzleV] = points.muzzle;
    flash.current.position.set(0, muzzleV, -muzzleU - 0.03);
    const firing = weapon.sinceShot < 0.035;
    flash.current.visible = firing;
    if (firing) {
      flash.current.rotation.z = Math.random() * Math.PI;
      flash.current.scale.setScalar((config.quiet ? 0.12 : pistol ? 0.15 : 0.32) * (0.8 + Math.random() * 0.4));
    }
    root.current.updateMatrixWorld(true);
    gun.current.localToWorld(viewmodel.muzzle.set(0, muzzleV, -muzzleU));
    gun.current.localToWorld(viewmodel.eject.set(0.03, points.eject[1], -points.eject[0]));
  }, -1);

  return (
    <group ref={root} visible={false}>
      <group scale={SCALE}>
        <group ref={gun}>
          {Object.entries(rigs).map(([id, rig]) => <primitive key={id} object={rig.group} />)}
          <mesh ref={flash} visible={false} renderOrder={6}>
            <planeGeometry />
            <meshBasicMaterial map={flashMap} color={[2.4, 2.1, 1.7]} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
          </mesh>
        </group>
      </group>
    </group>
  );
}
