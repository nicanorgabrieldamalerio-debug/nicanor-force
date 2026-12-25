// Works out how much sky light, bounced sunlight and lamp light reaches every vertex of a map.
// Doing this once here gives soft, realistic shading that costs a phone nothing.
// Run it after changing a map:  npm run bake

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { dockyard } from '../src/game/maps/dockyard.js';
import { trainingRange } from '../src/game/maps/trainingRange.js';
import { LIGHT_RANGE, PROBE_CELL, buildMeshes, isNear, meshFingerprint } from '../src/game/maps/meshBuilder.js';

const RAYS = 160;
const SUN = [-0.5, 0.5, 0.71];
const sunLength = Math.hypot(...SUN);
const sun = SUN.map((value) => value / sunLength);

// How much light each material reflects, as red, green, blue
const ALBEDO = {
  brick: [0.34, 0.17, 0.12], blue: [0.09, 0.2, 0.33], rust: [0.36, 0.13, 0.08], olive: [0.2, 0.23, 0.14], crate: [0.38, 0.27, 0.16],
  frame: [0.06, 0.07, 0.08], dark: [0.04, 0.04, 0.045], tyre: [0.03, 0.03, 0.03], glass: [0.05, 0.06, 0.07], ground: [0.12, 0.118, 0.112],
};
const DEFAULT_ALBEDO = [0.42, 0.41, 0.38];
const SUN_COLOR = [2.3, 1.8, 1.25];
const FILL = [0.4, 0.41, 0.43]; // light already bouncing around in shaded places

// Brightness of the sky in a direction, without the sun itself
const sky = (y) => (y > 0
  ? [0.62 + 0.55 * Math.exp(-y * 5), 0.76 + 0.3 * Math.exp(-y * 5), 1.0 + 0.02 * Math.exp(-y * 5)]
  : [0.3, 0.28, 0.25]);

// Evenly spread directions with more rays near the normal, as light arrives on a surface
const cosineRays = Array.from({ length: RAYS }, (_, i) => {
  const r = Math.sqrt((i + 0.5) / RAYS);
  const angle = i * 2.39996323;
  return [r * Math.cos(angle), r * Math.sin(angle), Math.sqrt(1 - r * r)];
});
const sphereRays = Array.from({ length: RAYS }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / RAYS;
  const angle = i * 2.39996323;
  return [Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y)];
});

function bake(map) {
  const meshes = buildMeshes(map);
  const boxes = map.blocks
    .filter((item) => !item.hidden && !item.rot && item.kind !== 'lamp' && isNear(map, item) && Math.min(...item.size) >= 0.08)
    .map(({ kind, x, y, z, size: [w, h, d] }) => ({
      min: [x - w / 2, y, z - d / 2], max: [x + w / 2, y + h, z + d / 2], albedo: ALBEDO[kind] ?? DEFAULT_ALBEDO,
    }));

  const inside = (p) => boxes.some(({ min, max }) => p.every((value, i) => value > min[i] + 0.004 && value < max[i] - 0.004));

  // The nearest surface a ray meets. anyHit = stop at the first one, for shadows.
  function trace(o, d, limit, anyHit) {
    let nearest = limit;
    let box = null;
    let axis = -1;
    for (const candidate of boxes) {
      const { min, max } = candidate;
      let near = 1e-3;
      let far = nearest;
      let side = -1;
      let missed = false;
      for (let i = 0; i < 3; i += 1) {
        const inverse = 1 / (Math.abs(d[i]) < 1e-9 ? 1e-9 : d[i]);
        let enter = (min[i] - o[i]) * inverse;
        let leave = (max[i] - o[i]) * inverse;
        if (enter > leave) [enter, leave] = [leave, enter];
        if (enter > near) {
          near = enter;
          side = i;
        }
        if (leave < far) far = leave;
        if (near > far) {
          missed = true;
          break;
        }
      }
      if (missed || side < 0) continue; // side < 0: the ray starts inside this box
      if (anyHit) return true;
      nearest = near;
      box = candidate;
      axis = side;
    }
    if (anyHit) return false;
    if (d[1] < 0) {
      const t = -o[1] / d[1];
      if (t > 1e-3 && t < nearest) return { t, albedo: ALBEDO.ground, normal: [0, 1, 0] };
    }
    if (!box) return null;
    const normal = [0, 0, 0];
    normal[axis] = d[axis] > 0 ? -1 : 1;
    return { t: nearest, albedo: box.albedo, normal };
  }

  function incoming(o, d) {
    const hit = trace(o, d, 90, false);
    if (!hit) return sky(d[1]);
    const point = o.map((value, i) => value + d[i] * hit.t + hit.normal[i] * 0.01);
    const facing = hit.normal[0] * sun[0] + hit.normal[1] * sun[1] + hit.normal[2] * sun[2];
    const lit = facing > 0 && !trace(point, sun, 90, true) ? facing : 0;
    return hit.albedo.map((albedo, i) => albedo * (SUN_COLOR[i] * lit + FILL[i]) * 1.6);
  }

  function lamps(o, n) {
    let total = 0;
    for (const [x, y, z] of map.lamps) {
      const to = [x - o[0], y - 0.2 - o[1], z - o[2]];
      const distance = Math.hypot(...to);
      const d = to.map((value) => value / distance);
      const facing = n ? Math.max(0, d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) : 0.5;
      if (distance > 14 || facing === 0 || trace(o, d, distance, true)) continue;
      total += (facing * 20) / (1 + distance * distance * 0.55);
    }
    return [total, total * 0.76, total * 0.46];
  }

  const surface = (p, n) => {
    const o = p.map((value, i) => value + n[i] * 0.025);
    if (inside(o)) return null;
    const tangent = Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = [n[1] * tangent[2] - n[2] * tangent[1], n[2] * tangent[0] - n[0] * tangent[2], n[0] * tangent[1] - n[1] * tangent[0]];
    const length = Math.hypot(...u);
    u.forEach((value, i) => { u[i] = value / length; });
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const got = [0, 0, 0];
    const open = [0, 0, 0];
    for (const [a, b, c] of cosineRays) {
      const d = [0, 1, 2].map((i) => u[i] * a + v[i] * b + n[i] * c);
      const light = incoming(o, d);
      const free = sky(d[1]);
      for (let i = 0; i < 3; i += 1) {
        got[i] += light[i];
        open[i] += free[i];
      }
    }
    const lamp = lamps(o, n);
    return got.map((value, i) => value / open[i] + lamp[i]);
  };

  const cache = new Map();
  const values = [];
  for (const { position, normal } of meshes) {
    const start = values.length / 3;
    const bad = [];
    for (let i = 0; i < position.length; i += 3) {
      const p = [position[i], position[i + 1], position[i + 2]];
      const n = [normal[i], normal[i + 1], normal[i + 2]];
      const outside = Math.abs(p[0]) > map.halfX + 3 || Math.abs(p[2]) > map.halfZ + 3;
      const key = [...p.map((value) => value.toFixed(2)), ...n.map((value) => value.toFixed(1))].join();
      if (!cache.has(key)) cache.set(key, outside ? [1, 1, 1] : surface(p, n));
      const light = cache.get(key);
      if (!light) bad.push(i);
      values.push(...(light ?? [0, 0, 0]));
    }
    // Vertices buried in another block take the light of the nearest good vertex beside them
    for (const i of bad) {
      let best = null;
      let bestDistance = 6;
      for (let j = Math.max(0, i - 240); j < Math.min(position.length, i + 240); j += 3) {
        const at = start * 3 + j;
        if (values[at] === 0) continue;
        const facing = normal[i] * normal[j] + normal[i + 1] * normal[j + 1] + normal[i + 2] * normal[j + 2];
        const distance = Math.hypot(position[i] - position[j], position[i + 1] - position[j + 1], position[i + 2] - position[j + 2]);
        if (facing > 0.5 && distance < bestDistance) {
          bestDistance = distance;
          best = at;
        }
      }
      for (let k = 0; k < 3; k += 1) values[start * 3 + i + k] = best === null ? 0.2 : values[best + k] * 0.8;
    }
  }

  // Light in the air, for soldiers and first-person weapons
  const probes = [];
  for (let z = -map.halfZ + PROBE_CELL / 2; z < map.halfZ; z += PROBE_CELL) {
    for (let x = -map.halfX + PROBE_CELL / 2; x < map.halfX; x += PROBE_CELL) {
      let p = [x, 1.3, z];
      for (let lift = 0; lift < 8 && inside(p); lift += 1) p = [x, p[1] + 0.7, z];
      const got = [0, 0, 0];
      const open = [0, 0, 0];
      for (const d of sphereRays) {
        const light = incoming(p, d);
        const free = sky(d[1]);
        for (let i = 0; i < 3; i += 1) {
          got[i] += light[i];
          open[i] += free[i];
        }
      }
      const lamp = lamps(p, null);
      probes.push(...got.map((value, i) => value / open[i] + lamp[i]));
    }
  }

  const encode = (list) => Uint8Array.from(list, (value) => Math.round(Math.sqrt(Math.min(1, value / LIGHT_RANGE)) * 255));
  const header = new Uint32Array([meshFingerprint(meshes), values.length / 3]);
  const triangles = meshes.reduce((sum, { index }) => sum + index.length / 3, 0);
  console.log(`${map.name}: ${values.length / 3} vertices (${cache.size} different), ${triangles} triangles, ${boxes.length} blocks`);
  return Buffer.concat([Buffer.from(header.buffer), encode(values), encode(probes)]);
}

const folder = path.join(import.meta.dirname, '..', 'public', 'assets', 'light');
await mkdir(folder, { recursive: true });
for (const map of [dockyard, trainingRange]) await writeFile(path.join(folder, `${map.id}.json`), JSON.stringify({ data: bake(map).toString('base64') }));
