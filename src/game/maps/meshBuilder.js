// Turns a map's list of blocks into triangle meshes, one per material.
// Pure maths with no Three.js, because two programs need exactly the same vertices:
// the game draws them, and tools/bake-light.mjs works out how much light reaches each one.

// Metres covered by one copy of each texture. Kinds not listed stretch one copy over each face.
const TEXTURE_METRES = {
  wall: 3, concrete: 3, brick: 2.4, barrier: 3, metal: 2.4, blue: 2, rust: 2, olive: 2, orange: 2, white: 2,
  hull: 8, frame: 1.5, steel: 1, dark: 1, hazard: 0.6, sack: 0.7, glass: 1, lamp: 1, tyre: 1, cone: 1,
};
// How round the edges are, in metres. Sharp edges are what makes 3D boxes look fake.
const BEVEL = { sack: 0.12, barrier: 0.045, crate: 0.018, concrete: 0.02, white: 0.05, orange: 0.05, tyre: 0.05 };
const SPACING = 1.3; // the longest gap between vertices, so light can change across a wall

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Positions along one side: both rounded edges, plus even steps between them
function gridLines(half, bevel, detailed, extra = []) {
  if (!detailed) return bevel ? [-half, -half + bevel, half - bevel, half] : [-half, half];
  const steps = Math.max(1, Math.ceil((half * 2 - bevel * 2) / SPACING));
  const lines = [-half];
  for (let i = 0; i <= steps; i += 1) lines.push(-half + bevel + ((half * 2 - bevel * 2) * i) / steps);
  lines.push(half, ...extra.filter((line) => line > -half + bevel && line < half - bevel));
  return [...new Set(lines.map((line) => +line.toFixed(4)))].sort((a, b) => a - b);
}

const FACES = [
  { axis: 0, sign: 1, u: 2, v: 1, flip: -1 }, { axis: 0, sign: -1, u: 2, v: 1, flip: 1 },
  { axis: 1, sign: 1, u: 0, v: 2, flip: 1 }, { axis: 1, sign: -1, u: 0, v: 2, flip: 1 },
  { axis: 2, sign: 1, u: 0, v: 1, flip: 1 }, { axis: 2, sign: -1, u: 0, v: 1, flip: -1 },
];

function addBox(mesh, item, detailed) {
  const { kind, x, y, z, size } = item;
  const half = size.map((value) => value / 2);
  const smallest = Math.min(...size);
  const bevel = detailed && smallest > 0.09 ? Math.min(BEVEL[kind] ?? 0.012, smallest * 0.3) : 0;
  const onGround = y < 0.05;
  // More rows near the ground, where contact shadows change quickly
  const lines = [
    gridLines(half[0], bevel, detailed),
    gridLines(half[1], bevel, detailed, onGround && size[1] > 0.9 ? [-half[1] + 0.18, -half[1] + 0.55] : []),
    gridLines(half[2], bevel, detailed),
  ];
  const centre = [x, y + half[1], z];
  const metres = TEXTURE_METRES[kind];

  for (const { axis, sign, u, v, flip } of FACES) {
    if (axis === 1 && sign === -1 && onGround) continue; // never visible
    const start = mesh.position.length / 3;
    const us = lines[u];
    const vs = lines[v];
    for (const pv of vs) {
      for (const pu of us) {
        const point = [0, 0, 0];
        point[axis] = half[axis] * sign;
        point[u] = pu;
        point[v] = pv;
        const normal = [0, 0, 0];
        normal[axis] = sign;
        if (bevel) {
          // Pull edges and corners onto a small sphere around the inner box
          const inner = point.map((value, i) => clamp(value, -half[i] + bevel, half[i] - bevel));
          const away = point.map((value, i) => value - inner[i]);
          const length = Math.hypot(...away);
          for (let i = 0; i < 3; i += 1) {
            normal[i] = away[i] / length;
            point[i] = inner[i] + normal[i] * bevel;
          }
        }
        mesh.position.push(...point.map((value, i) => value + centre[i]));
        mesh.normal.push(...normal);
        if (metres) {
          const world = (i) => point[i] + centre[i];
          mesh.uv.push((world(u) * flip) / metres, (axis === 1 ? -world(v) : world(v)) / metres);
        } else {
          mesh.uv.push(((pu / half[u]) * flip) / 2 + 0.5, pv / half[v] / 2 + 0.5);
        }
      }
    }
    // Keep triangles facing outward
    const outward = axis === 1 ? sign < 0 : sign * (axis === 0 ? -1 : 1) > 0;
    for (let row = 0; row < vs.length - 1; row += 1) {
      for (let column = 0; column < us.length - 1; column += 1) {
        const a = start + row * us.length + column;
        const b = a + 1;
        const c = a + us.length;
        const d = c + 1;
        mesh.index.push(...(outward ? [a, b, d, a, d, c] : [a, d, b, a, c, d]));
      }
    }
  }
}

// round: 'x', 'y' or 'z' = the direction of a cylinder. top = the width at the far end, 1 = the same
function addCylinder(mesh, { kind, x, y, z, size, round, top = 1 }, detailed) {
  const axis = { x: 0, y: 1, z: 2 }[round];
  const [a, b] = [0, 1, 2].filter((i) => i !== axis);
  const centre = [x, y + size[1] / 2, z];
  const widest = Math.max(size[a], size[b]);
  const sides = detailed ? (widest < 0.25 ? 8 : widest < 0.7 ? 18 : 26) : widest > 3 ? 28 : 10;
  const metres = TEXTURE_METRES[kind] ?? 1;
  const rows = detailed ? Math.max(1, Math.ceil(size[axis] / 1.6)) : 1;
  const put = (angle, along, scale, normal) => {
    const point = [0, 0, 0];
    point[axis] = along * size[axis];
    point[a] = (Math.cos(angle) * size[a] * scale) / 2;
    point[b] = (Math.sin(angle) * size[b] * scale) / 2;
    mesh.position.push(...point.map((value, i) => value + centre[i]));
    mesh.normal.push(...normal);
  };
  let start = mesh.position.length / 3;
  for (let row = 0; row <= rows; row += 1) {
    for (let side = 0; side <= sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const normal = [0, 0, 0];
      normal[a] = Math.cos(angle);
      normal[b] = Math.sin(angle);
      const t = row / rows;
      put(angle, t - 0.5, 1 + (top - 1) * t, normal);
      mesh.uv.push(((side / sides) * widest * Math.PI) / metres, ((t - 0.5) * size[axis] + centre[axis]) / metres);
    }
  }
  const mirrored = axis === 1; // keeps triangles facing outward for each direction
  const quad = (p, q, r, s) => mesh.index.push(...(mirrored ? [p, s, q, p, r, s] : [p, q, s, p, s, r]));
  for (let row = 0; row < rows; row += 1) {
    for (let side = 0; side < sides; side += 1) {
      const p = start + row * (sides + 1) + side;
      quad(p, p + 1, p + sides + 1, p + sides + 2);
    }
  }
  for (const end of [-1, 1]) {
    if (axis === 1 && end === -1 && y < 0.05) continue;
    start = mesh.position.length / 3;
    const normal = [0, 0, 0];
    normal[axis] = end;
    put(0, end * 0.5, 0, normal);
    mesh.uv.push(0, 0);
    for (let side = 0; side <= sides; side += 1) {
      const angle = (side / sides) * Math.PI * 2;
      const scale = end === 1 ? top : 1;
      put(angle, end * 0.5, scale, normal);
      mesh.uv.push((Math.cos(angle) * widest) / 2 / metres, (Math.sin(angle) * widest) / 2 / metres);
    }
    for (let side = 1; side <= sides; side += 1) {
      const outward = (end === 1) !== mirrored;
      mesh.index.push(start, ...(outward ? [start + side, start + side + 1] : [start + side + 1, start + side]));
    }
  }
}

// Turns decoration by [x, y, z] radians around its own centre
function rotate(mesh, from, { x, y, z, size, rot }) {
  const centre = [x, y + size[1] / 2, z];
  const [rx, ry, rz] = rot;
  const turn = ([px, py, pz]) => {
    let [a, b, c] = [px, py * Math.cos(rx) - pz * Math.sin(rx), py * Math.sin(rx) + pz * Math.cos(rx)];
    [a, c] = [a * Math.cos(ry) + c * Math.sin(ry), -a * Math.sin(ry) + c * Math.cos(ry)];
    return [a * Math.cos(rz) - b * Math.sin(rz), a * Math.sin(rz) + b * Math.cos(rz), c];
  };
  for (let i = from; i < mesh.position.length; i += 3) {
    const point = turn([0, 1, 2].map((j) => mesh.position[i + j] - centre[j]));
    const normal = turn([0, 1, 2].map((j) => mesh.normal[i + j]));
    for (let j = 0; j < 3; j += 1) {
      mesh.position[i + j] = point[j] + centre[j];
      mesh.normal[i + j] = normal[j];
    }
  }
}

export const isNear = (map, { x, z, size: [w, , d] }) =>
  Math.abs(x) - w / 2 < map.halfX + 2 && Math.abs(z) - d / 2 < map.halfZ + 2;

export function buildMeshes(map) {
  const meshes = new Map();
  for (const item of map.blocks) {
    if (item.hidden) continue;
    if (!meshes.has(item.kind)) meshes.set(item.kind, { kind: item.kind, position: [], normal: [], uv: [], index: [] });
    const mesh = meshes.get(item.kind);
    const from = mesh.position.length;
    const detailed = isNear(map, item);
    if (item.round) addCylinder(mesh, item, detailed);
    else addBox(mesh, item, detailed);
    if (item.rot) rotate(mesh, from, item);
  }

  // The ground is a grid, so it can carry baked light too
  const ground = { kind: 'ground', position: [], normal: [], uv: [], index: [] };
  const cell = 0.5;
  const columns = Math.round((map.halfX * 2) / cell);
  const rows = Math.round((map.halfZ * 2) / cell);
  for (let row = 0; row <= rows; row += 1) {
    for (let column = 0; column <= columns; column += 1) {
      const x = column * cell - map.halfX;
      const z = row * cell - map.halfZ;
      ground.position.push(x, 0, z);
      ground.normal.push(0, 1, 0);
      ground.uv.push(column / columns, 1 - row / rows);
      if (row < rows && column < columns) {
        const a = row * (columns + 1) + column;
        ground.index.push(a, a + columns + 1, a + 1, a + 1, a + columns + 1, a + columns + 2);
      }
    }
  }
  return [...meshes.values(), ground];
}

// A short fingerprint, so the game can tell when the baked light belongs to an older map
export function meshFingerprint(meshes) {
  let hash = 2166136261;
  for (const { position } of meshes) {
    for (let i = 0; i < position.length; i += 7) hash = Math.imul(hash ^ Math.round(position[i] * 100), 16777619);
  }
  return hash >>> 0;
}

export const PROBE_CELL = 2; // metres between the light samples used for soldiers
export const LIGHT_RANGE = 2.5; // the brightest value the light file can hold
