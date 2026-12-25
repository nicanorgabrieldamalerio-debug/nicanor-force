import * as THREE from 'three';
import { withProbeLight } from '../../maps/assets.js';
import { normalFromHeight, paint, speckle, stains, toTexture } from '../../maps/textures.js';

let materials;

// Shared by first-person weapons and the ones soldiers carry
export function weaponMaterials() {
  if (materials) return materials;

  const grain = paint(256, (ctx, size) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    speckle(ctx, size, 9000, 0.35);
  });
  // Uneven gloss: handled metal is never perfectly even
  const wear = paint(256, (ctx, size) => {
    ctx.fillStyle = '#d0d0d0';
    ctx.fillRect(0, 0, size, size);
    stains(ctx, size, 22, 0.35);
    ctx.strokeStyle = 'rgba(40,40,40,0.5)';
    for (let i = 0; i < 26; i += 1) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.lineWidth = 0.5 + Math.random();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 14);
      ctx.stroke();
    }
  });
  // Geometry UVs are in metres, so these repeat every 6 to 12 cm
  const repeat = (texture, times) => {
    texture.repeat.set(times, times);
    return texture;
  };
  const normalMap = repeat(normalFromHeight(grain, 1.2), 14);
  const roughnessMap = repeat(toTexture(wear, { color: false }), 7);
  const make = (options) => withProbeLight(new THREE.MeshStandardMaterial({ normalMap, roughnessMap, ...options }));

  materials = {
    metal: make({ color: '#5a6068', roughness: 0.42, metalness: 0.85, normalScale: new THREE.Vector2(0.25, 0.25) }),
    polymer: make({ color: '#6a644f', roughness: 0.78, metalness: 0 }),
    dark: make({ color: '#1e2125', roughness: 0.6, metalness: 0.35, normalScale: new THREE.Vector2(0.5, 0.5) }),
    rubber: make({ color: '#17191b', roughness: 0.95, metalness: 0, normalScale: new THREE.Vector2(1.4, 1.4) }),
    accent: new THREE.MeshStandardMaterial({ color: '#2b7dff', roughness: 0.45, emissive: '#0d3f9c', emissiveIntensity: 0.5 }),
    brass: withProbeLight(new THREE.MeshStandardMaterial({ color: '#c99a4b', roughness: 0.3, metalness: 1 })),
    glass: new THREE.MeshStandardMaterial({ color: '#7fb4ff', roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }),
    dot: new THREE.MeshBasicMaterial({ color: '#ff3b28', toneMapped: false, transparent: true, side: THREE.DoubleSide, map: dotTexture(), depthWrite: false }),
  };
  return materials;
}

function dotTexture() {
  return toTexture(
    paint(64, (ctx) => {
      const glow = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
      glow.addColorStop(0, 'rgba(255,255,255,1)');
      glow.addColorStop(0.45, 'rgba(255,255,255,1)');
      glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 64, 64);
    }),
  );
}

// A group of meshes, plus the moving parts by name
export function createWeaponMesh(model, { castShadow = false } = {}) {
  const shared = weaponMaterials();
  const root = new THREE.Group();
  const nodes = {};
  for (const [name, geometries] of Object.entries(model.nodes)) {
    const node = new THREE.Group();
    for (const [material, geometry] of Object.entries(geometries)) {
      const mesh = new THREE.Mesh(geometry, shared[material]);
      mesh.castShadow = castShadow && material !== 'glass' && material !== 'dot';
      if (material === 'glass') mesh.renderOrder = 1;
      if (material === 'dot') mesh.renderOrder = 2;
      node.add(mesh);
    }
    nodes[name] = node;
    root.add(node);
  }
  return { root, nodes };
}
