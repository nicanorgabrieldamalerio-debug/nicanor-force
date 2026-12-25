import { asset } from './assets.js';
import { LIGHT_RANGE, PROBE_CELL, buildMeshes, meshFingerprint } from './meshBuilder.js';

const loaded = new Map();
let current = null; // the map being played

const DARKEST = 0.09; // even a closed room is never completely black
const decode = (value) => DARKEST + (value / 255) ** 2 * LIGHT_RANGE;

async function load(map) {
  const meshes = buildMeshes(map);
  let bytes = null;
  try {
    const response = await fetch(asset(`light/${map.id}.json`));
    if (response.ok) {
      const text = atob((await response.json()).data);
      bytes = Uint8Array.from(text, (letter) => letter.charCodeAt(0));
    }
  } catch {
    // The map still works without baked light. It only looks flatter.
  }
  const total = meshes.reduce((sum, { position }) => sum + position.length / 3, 0);
  if (bytes) {
    const [fingerprint, count] = new Uint32Array(bytes.buffer, 0, 2);
    if (fingerprint !== meshFingerprint(meshes) || count !== total) {
      console.warn(`The baked light for ${map.name} is out of date. Run: npm run bake`);
      bytes = null;
    }
  }
  let offset = 8;
  for (const mesh of meshes) {
    const { length } = mesh.position;
    mesh.baked = new Float32Array(length).fill(1);
    if (bytes) for (let i = 0; i < length; i += 1) mesh.baked[i] = decode(bytes[offset + i]);
    offset += length;
  }
  return { map, meshes, probes: bytes ? Float32Array.from(bytes.subarray(offset), decode) : null };
}

export function loadMap(map) {
  if (!loaded.has(map.id)) loaded.set(map.id, load(map));
  return loaded.get(map.id);
}

export function setMapLight(data) {
  current = data;
}

// The light at a place, blended between the four nearest samples. Writes red, green, blue to "out".
export function sampleLight(x, z, out) {
  if (!current?.probes) return out.set(1, 1, 1);
  const { map, probes } = current;
  const columns = Math.ceil((map.halfX * 2) / PROBE_CELL);
  const rows = Math.ceil((map.halfZ * 2) / PROBE_CELL);
  const u = Math.max(0, Math.min(columns - 1.001, (x + map.halfX) / PROBE_CELL - 0.5));
  const v = Math.max(0, Math.min(rows - 1.001, (z + map.halfZ) / PROBE_CELL - 0.5));
  const c = Math.floor(u);
  const r = Math.floor(v);
  const a = u - c;
  const b = v - r;
  const at = (column, row, i) => probes[(Math.min(rows - 1, row) * columns + Math.min(columns - 1, column)) * 3 + i];
  const mix = (i) => (at(c, r, i) * (1 - a) + at(c + 1, r, i) * a) * (1 - b) + (at(c, r + 1, i) * (1 - a) + at(c + 1, r + 1, i) * a) * b;
  return out.set(mix(0), mix(1), mix(2));
}
