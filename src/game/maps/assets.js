import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Where files in "public" live. Works from any folder, not only the top of a website.
export const asset = (path) => `${import.meta.env.BASE_URL}assets/${path}`;

const loader = new THREE.TextureLoader();
const cache = new Map();

// Each image is downloaded once and shared. color = false for normal and roughness maps.
export function loadTexture(name, { color = true, repeat = true } = {}) {
  const key = `${name}${color}`;
  if (!cache.has(key)) {
    cache.set(key, loader.loadAsync(asset(`textures/${name}.webp`)).then((texture) => {
      if (repeat) {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
      }
      texture.anisotropy = 8;
      if (color) texture.colorSpace = THREE.SRGBColorSpace;
      return texture;
    }));
  }
  return cache.get(key);
}

const models = new Map();
// A .glb file from assets/models. The playable preview packs the same bytes in a .json file,
// because the page host does not deliver .glb files to everyone.
export function loadModel(name) {
  if (!models.has(name)) {
    models.set(name, (async () => {
      const packed = import.meta.env.VITE_PREVIEW === '1';
      const response = await fetch(asset(`models/${name}.${packed ? 'json' : 'glb'}`));
      if (!response.ok) throw new Error(`Could not load the model ${name}`);
      const bytes = packed
        ? Uint8Array.from(atob((await response.json()).data), (letter) => letter.charCodeAt(0)).buffer
        : await response.arrayBuffer();
      return (await new GLTFLoader().parseAsync(bytes, '')).scene;
    })());
  }
  return models.get(name);
}

const small = window.matchMedia('(pointer: coarse)').matches;
let sky;
export function loadSky() {
  sky ??= loadTexture(small ? 'sky_small' : 'sky', { repeat: false }).then((texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  });
  return sky;
}

let surfaces;
// Everything the maps are painted with, as finished materials
export function loadSurfaces() {
  surfaces ??= buildSurfaces();
  return surfaces;
}

async function buildSurfaces() {
  const names = ['asphalt', 'concrete', 'brick', 'sheet', 'wood', 'painted', 'sack'];
  const data = { color: false };
  const sets = Object.fromEntries(await Promise.all(names.map(async (name) => {
    const [map, normalMap, roughnessMap] = await Promise.all([loadTexture(name), loadTexture(`${name}_n`, data), loadTexture(`${name}_r`, data)]);
    return [name, { map, normalMap, roughnessMap }];
  })));
  const [blue, rust, olive, normalMap, roughnessMap] = await Promise.all([
    loadTexture('container_blue'), loadTexture('container_rust'), loadTexture('container_olive'),
    loadTexture('container_n', data), loadTexture('container_r', data),
  ]);
  const { hazardTexture } = await import('./textures.js');

  const bump = (value) => new THREE.Vector2(value, value);
  const make = (options) => withBakedLight(new THREE.MeshStandardMaterial({ roughness: 1, ...options }));
  const paint = (color, options) => make({ ...sets.painted, color, ...options });
  return {
    wall: make({ ...sets.concrete }),
    concrete: make({ ...sets.concrete, color: '#e4e1d8' }),
    barrier: make({ ...sets.concrete, color: '#fffdf4' }),
    brick: make({ ...sets.brick }),
    metal: make({ ...sets.sheet, metalness: 0.35 }),
    crate: make({ ...sets.wood }),
    sack: make({ ...sets.sack, normalScale: bump(1.3) }),
    blue: make({ map: blue, normalMap, roughnessMap, metalness: 0.12 }),
    rust: make({ map: rust, normalMap, roughnessMap, metalness: 0.12 }),
    olive: make({ map: olive, normalMap, roughnessMap, metalness: 0.12 }),
    frame: paint('#4c535b', { metalness: 0.4 }),
    steel: paint('#98a0a6', { metalness: 0.65 }),
    dark: paint('#2b2e32', { metalness: 0.15 }),
    white: paint('#d3d4cf'),
    orange: paint('#c4602f'),
    cone: paint('#e2571e'),
    hull: paint('#2c3a49'),
    tyre: paint('#1d1d1e', { normalScale: bump(2) }),
    hazard: make({ map: hazardTexture(), normalMap: sets.painted.normalMap, roughness: 0.7 }),
    glass: make({ color: '#16222c', roughness: 0.05, metalness: 0.75, envMapIntensity: 1.6 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff2d6', emissive: '#ffdca0', emissiveIntensity: 3 }),
    ground: sets.asphalt,
  };
}

// ---- Light worked out ahead of time by tools/bake-light.mjs

const HEAD = '#include <common>';
const APPLY = '#include <aomap_fragment>';

// Scales sky and reflected light by the value stored in each vertex. Direct sunlight is not touched.
export function withBakedLight(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(HEAD, `${HEAD}\nattribute vec3 baked;\nvarying vec3 vBaked;`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBaked = baked;');
    shader.fragmentShader = shader.fragmentShader
      .replace(HEAD, `${HEAD}\nvarying vec3 vBaked;`)
      .replace(APPLY, `${APPLY}
        reflectedLight.indirectDiffuse *= vBaked;
        reflectedLight.indirectSpecular *= min(1.2, dot(vBaked, vec3(0.36)));`);
  };
  material.customProgramCacheKey = () => 'baked';
  return material;
}

// The same for things that move: one light value for the whole object, set before it is drawn
export function withProbeLight(material) {
  const probe = { value: new THREE.Vector3(1, 1, 1) };
  material.userData.probe = probe;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.probeLight = probe;
    shader.fragmentShader = shader.fragmentShader
      .replace(HEAD, `${HEAD}\nuniform vec3 probeLight;`)
      .replace(APPLY, `${APPLY}
        reflectedLight.indirectDiffuse *= probeLight;
        reflectedLight.indirectSpecular *= min(1.2, dot(probeLight, vec3(0.36)));`);
  };
  material.customProgramCacheKey = () => 'probe';
  return material;
}

// Gives every mesh under "root" the light value in "light" (a Vector3 that changes as it moves)
export function followLight(root, light) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.onBeforeRender = (renderer, scene, camera, geometry, material) => {
      const probe = material.userData.probe;
      if (!probe) return;
      probe.value.copy(light);
      material.uniformsNeedUpdate = true;
    };
  });
}
