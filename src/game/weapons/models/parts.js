import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Building blocks for weapon models. Positions use:
//   u = metres forward from the pistol grip, v = height, x = to the right.
// The origin of every weapon is the top centre of its pistol grip.

const shapeFrom = (points) => new THREE.Shape(points.map(([u, v]) => new THREE.Vector2(u, v)));

// A side profile given thickness, with bevelled edges that catch the light
export function plate(points, width, { bevel = 0.003, x = 0, holes = [] } = {}) {
  const shape = shapeFrom(points);
  shape.holes = holes.map(shapeFrom);
  const depth = Math.max(0.0005, width - bevel * 2);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateY(Math.PI / 2);
  geometry.translate(x, 0, 0);
  return toCreasedNormals(geometry, 0.6);
}

export function block(u0, u1, v0, v1, width, { x = 0, bevel = 0.0025 } = {}) {
  return plate([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], width, { x, bevel });
}

// A cylinder or cone along the barrel. sides: 8 with flat = an octagonal handguard
export function tube(u0, u1, v, radius, { end = radius, x = 0, sides = 20, flat = false, open = false } = {}) {
  let geometry = new THREE.CylinderGeometry(end, radius, u1 - u0, sides, 1, open);
  if (flat) geometry.rotateY(Math.PI / sides);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(x, v, -(u0 + u1) / 2);
  geometry = geometry.toNonIndexed();
  if (flat) geometry.computeVertexNormals();
  return geometry;
}

// A cylinder lying across the weapon: pins, bolts, knobs
export function pin(u, v, radius, width, { x = 0, sides = 12 } = {}) {
  const geometry = new THREE.CylinderGeometry(radius, radius, width, sides);
  geometry.rotateZ(Math.PI / 2);
  geometry.translate(x, v, -u);
  return geometry.toNonIndexed();
}

// A frame seen from behind, such as a sight window
export function hoop(u0, u1, outer, inner, v) {
  const rect = ([w, h, r]) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w + r, -h).lineTo(w - r, -h).quadraticCurveTo(w, -h, w, -h + r).lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r);
    shape.lineTo(-w, -h + r).quadraticCurveTo(-w, -h, -w + r, -h);
    return shape;
  };
  const shape = rect(outer);
  shape.holes = [rect(inner)];
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: u1 - u0, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelOffset: -0.0015, bevelSegments: 1,
  });
  geometry.translate(0, v, -u1);
  return toCreasedNormals(geometry, 0.6);
}

export function rail(u0, u1, v, width = 0.021) {
  const parts = [block(u0, u1, v, v + 0.004, width, { bevel: 0.001 })];
  for (let u = u0 + 0.003; u < u1 - 0.005; u += 0.0105) {
    parts.push(block(u, u + 0.0055, v + 0.003, v + 0.0085, width, { bevel: 0.0008 }));
  }
  return parts;
}

// ribs: thin raised lines across a surface, for grips, magazines and pumps
export function ribs(count, make) {
  return Array.from({ length: count }, (_, index) => make(index));
}

// A dot or reticle that glows on a sight's glass
export function reticle(u, v, size) {
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.translate(0, v, -u);
  return geometry.toNonIndexed();
}

// Collects geometry by moving part and material, then merges it so each pair is one draw call.
export function assemble(pieces) {
  const nodes = {};
  for (const [node, material, geometry] of pieces) {
    const list = ((nodes[node] ??= {})[material] ??= []);
    list.push(...[geometry].flat(2));
  }
  for (const node of Object.values(nodes)) {
    for (const material of Object.keys(node)) {
      const merged = mergeGeometries(node[material].map((part) => {
        const clean = part.index ? part.toNonIndexed() : part;
        for (const name of Object.keys(clean.attributes)) {
          if (!['position', 'normal', 'uv'].includes(name)) clean.deleteAttribute(name);
        }
        return clean;
      }));
      node[material].forEach((part) => part.dispose());
      node[material] = merged;
    }
  }
  return nodes;
}
