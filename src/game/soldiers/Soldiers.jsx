import { use, useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { session, TEAMS } from '../session.js';
import { useGameStore } from '../../stores/gameStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import { playStep } from '../audio/sound.js';
import { followLight, loadModel, loadTexture, withProbeLight } from '../maps/assets.js';
import { sampleLight } from '../maps/mapLight.js';
import { paint, toTexture } from '../maps/textures.js';
import { weaponModel } from '../weapons/models/weaponModels.js';
import { createWeaponMesh } from '../weapons/models/weaponMaterials.js';
import { SoldierRig } from './soldierRig.js';

const model = loadModel('soldier');

const BANDS = [['#2b7dff', '#1450c0'], ['#ff5a36', '#c02a10']];
const KIT = ['#a3a18c', '#6b6258'];

export async function loadUniforms() {
  const [nf, rt, folds] = await Promise.all([loadTexture('uniform_nf'), loadTexture('uniform_rt'), loadTexture('cloth_n', { color: false })]);
  const nylon = folds.clone();
  nylon.repeat.set(2, 2);
  const make = (options) => withProbeLight(new THREE.MeshStandardMaterial(options));
  return [nf, rt].map((map, team) => ({
    cloth: make({ map, normalMap: folds, normalScale: new THREE.Vector2(1.3, 1.3), vertexColors: true, roughness: 0.95 }),
    kit: make({ normalMap: nylon, normalScale: new THREE.Vector2(0.8, 0.8), color: KIT[team], vertexColors: true, roughness: 0.84 }),
    lens: make({ color: '#141d26', roughness: 0.04, metalness: 0.75, envMapIntensity: 1.8 }),
    band: make({ color: BANDS[team][0], emissive: BANDS[team][1], emissiveIntensity: 0.7, roughness: 0.7 }),
  }));
}
let uniforms;
const uniformsReady = () => (uniforms ??= loadUniforms());

function blobShadow() {
  const texture = toTexture(paint(64, (ctx) => {
    const spot = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    spot.addColorStop(0, 'rgba(0,0,0,0.6)');
    spot.addColorStop(0.5, 'rgba(0,0,0,0.3)');
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, 64, 64);
  }));
  return new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
}
let blob;

function nameplate(name, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.font = '600 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(5,8,12,0.8)';
  ctx.strokeText(name, 128, 34);
  ctx.fillStyle = 'white';
  ctx.fillText(name, 128, 34);
  ctx.beginPath();
  ctx.moveTo(116, 50);
  ctx.lineTo(140, 50);
  ctx.lineTo(128, 64);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fill();
  const material = new THREE.SpriteMaterial({ map: toTexture(canvas), depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, fog: false, toneMapped: false });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.2, 0.0625, 1);
  sprite.renderOrder = 10;
  return sprite;
}

const BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.7);
const GUN_ON_SIDE = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.7, Math.PI / 2 - 0.08));

export class SoldierView {
  constructor(source, materials, soldier) {
    this.root = new THREE.Group();
    this.tilt = new THREE.Group(); // tips over when the soldier falls
    this.root.add(this.tilt);
    const body = clone(source);
    const bones = {};
    body.traverse((object) => {
      if (object.isBone) bones[object.name] = object;
      if (object.isSkinnedMesh) {
        const kind = object.material.name;
        object.material = materials[soldier.team][kind];
        object.castShadow = kind === 'cloth' || kind === 'kit';
        object.receiveShadow = true;
        object.boundingSphere = BOUNDS; // the default follows the T-pose only
      }
    });
    this.tilt.add(body);
    this.light = new THREE.Vector3(1, 1, 1);
    this.lightLeft = 0;
    followLight(body, this.light);
    // Used instead of a real moving shadow on low quality
    blob ??= blobShadow();
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), blob);
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.015;
    this.root.add(this.shadow);
    this.rig = new SoldierRig(bones);
    if (soldier.team === 0 && !soldier.isPlayer) {
      this.plate = nameplate(soldier.name, TEAMS[0].color);
      this.root.add(this.plate);
    }
    this.weaponId = null;
    this.wasAlive = true;
  }

  holdWeapon(id) {
    if (this.weaponId === id) return;
    if (this.weapon) this.root.remove(this.weapon);
    this.weaponId = id;
    this.points = weaponModel(id).points;
    this.weapon = createWeaponMesh(weaponModel(id), { castShadow: true }).root;
    followLight(this.weapon, this.light);
    this.root.add(this.weapon);
  }

  update(soldier, camera, dt, playing, movingShadows = true) {
    const deadFor = soldier.alive ? -1 : session.time - soldier.diedAt;
    if (soldier.alive && !this.wasAlive) this.rig.reset();
    this.wasAlive = soldier.alive;
    // The player's own body shows in third person, and after they are taken down
    this.root.visible = !soldier.isPlayer || !soldier.alive || (session.thirdPerson && !session.cameraTooClose);
    if (!this.root.visible) return;
    this.holdWeapon(soldier.gun.config.id);

    const { position } = soldier;
    this.root.position.set(position.x, position.y, position.z);
    this.root.rotation.y = soldier.yaw;
    this.shadow.visible = !movingShadows;
    this.lightLeft -= dt;
    if (this.lightLeft <= 0) {
      this.lightLeft = 0.1;
      sampleLight(position.x, position.z, this.light);
    }
    const engaged = soldier.ads > 0.1 || Boolean(soldier.brain?.enemy) || session.time - soldier.lastShotAt < 1.6 || soldier.gun.reloadLeft > 0;
    this.rig.update(soldier, this.points, engaged, deadFor, dt);

    if (deadFor >= 0) {
      const { back, twist } = soldier.fall;
      const t = Math.min(1, Math.max(0, deadFor - 0.08) / 0.62);
      const settle = t >= 1 ? Math.exp(-(deadFor - 0.7) * 9) * Math.sin((deadFor - 0.7) * 24) * 0.035 : 0;
      this.tilt.rotation.set(back * ((Math.PI / 2) * t ** 2.2 - 0.03 - settle), twist * t, 0);
      this.tilt.position.y = 0.15 * t * t;
      // The weapon drops beside the body
      const drop = Math.min(1, deadFor / 0.5);
      this.weapon.position.copy(this.rig.gunPosition);
      this.weapon.position.x += drop * 0.35;
      this.weapon.position.y = THREE.MathUtils.lerp(this.rig.gunPosition.y, 0.03, drop ** 2);
      this.weapon.quaternion.copy(this.rig.gunRotation).slerp(GUN_ON_SIDE, drop);
    } else {
      this.tilt.rotation.set(0, 0, 0);
      this.tilt.position.y = 0;
      this.weapon.position.copy(this.rig.gunPosition);
      this.weapon.quaternion.copy(this.rig.gunRotation);
      if (this.rig.stepped && playing) playStep(position, soldier.sprinting, camera);
    }
    if (this.plate) {
      this.plate.visible = playing && soldier.alive;
      this.plate.position.y = 2.12 - soldier.crouch * 0.5;
      const distance = camera.position.distanceTo(this.root.position);
      this.plate.material.opacity = distance > 30 ? 0.55 : 0.9;
    }
  }
}

export default function Soldiers() {
  const scene = use(model);
  const camera = useThree((state) => state.camera);
  const matchId = useGameStore((state) => state.matchId);
  const materials = use(uniformsReady());
  const movingShadows = useSettingsStore((state) => state.quality !== 'low');
  const views = useMemo(
    () => session.soldiers.map((soldier) => new SoldierView(scene, materials, soldier)),
    // A new match means a new set of soldiers
    [scene, materials, matchId], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => () => {
    for (const view of views) {
      view.root.traverse((object) => { if (object.isSkinnedMesh) object.skeleton.dispose(); });
      view.shadow.geometry.dispose();
      view.plate?.material.map.dispose();
      view.plate?.material.dispose();
    }
  }, [views]);

  useFrame((_, delta) => {
    const { phase } = useGameStore.getState();
    const frozen = phase === 'paused' || phase === 'gameover';
    const dt = frozen ? 0 : Math.min(delta, 0.05);
    views.forEach((view, index) => {
      const soldier = session.soldiers[index];
      if (soldier) view.update(soldier, camera, dt, phase === 'playing', movingShadows);
    });
  });

  return views.map((view, index) => <primitive key={`${matchId}-${index}`} object={view.root} />);
}
