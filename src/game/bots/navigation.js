import { PLAYER_HEIGHT } from '../physics/collision.js';

// Bots walk on a grid of half-metre squares. Squares touching an obstacle are closed.
const CELL = 0.5;
const CLEARANCE = 0.42; // a little more than the soldier's radius
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

export function createNavigation({ halfX, halfZ, colliders }) {
  const columns = Math.round((halfX * 2) / CELL);
  const rows = Math.round((halfZ * 2) / CELL);
  const open = new Uint8Array(columns * rows).fill(1);
  const toCell = (x, z) => [
    Math.max(0, Math.min(columns - 1, Math.floor((x + halfX) / CELL))),
    Math.max(0, Math.min(rows - 1, Math.floor((z + halfZ) / CELL))),
  ];
  const centre = (index) => ({
    x: ((index % columns) + 0.5) * CELL - halfX,
    z: (Math.floor(index / columns) + 0.5) * CELL - halfZ,
  });

  for (let index = 0; index < open.length; index += 1) {
    const { x, z } = centre(index);
    const nearEdge = Math.abs(x) > halfX - CLEARANCE || Math.abs(z) > halfZ - CLEARANCE;
    if (nearEdge || colliders.some(({ min, max }) =>
      min[1] < PLAYER_HEIGHT && max[1] > 0.05 &&
      x > min[0] - CLEARANCE && x < max[0] + CLEARANCE &&
      z > min[2] - CLEARANCE && z < max[2] + CLEARANCE)) open[index] = 0;
  }

  const isOpen = (x, z) => {
    const [column, row] = toCell(x, z);
    return open[row * columns + column] === 1;
  };

  // The closest open square, searching outward in rings
  function nearestOpen(x, z) {
    const [column, row] = toCell(x, z);
    for (let ring = 0; ring < 12; ring += 1) {
      let best = -1;
      let bestDistance = Infinity;
      for (let dr = -ring; dr <= ring; dr += 1) {
        for (let dc = -ring; dc <= ring; dc += 1) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = column + dc;
          const r = row + dr;
          if (c < 0 || r < 0 || c >= columns || r >= rows || !open[r * columns + c]) continue;
          const point = centre(r * columns + c);
          const distance = Math.hypot(point.x - x, point.z - z);
          if (distance < bestDistance) {
            bestDistance = distance;
            best = r * columns + c;
          }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // True when a soldier can walk straight from a to b
  function canWalk(a, b) {
    const distance = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.ceil(distance / (CELL * 0.4));
    for (let i = 1; i <= steps; i += 1) {
      if (!isOpen(a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps)) return false;
    }
    return true;
  }

  const cost = new Float32Array(open.length);
  const parent = new Int32Array(open.length);
  const visited = new Uint32Array(open.length);
  let search = 0;

  // A* search. Returns corner points to walk through, or null when there is no way.
  function findPath(from, to) {
    const start = nearestOpen(from.x, from.z);
    const goal = nearestOpen(to.x, to.z);
    if (start < 0 || goal < 0) return null;
    search += 1;
    const goalColumn = goal % columns;
    const goalRow = Math.floor(goal / columns);
    const estimate = (index) => {
      const dc = Math.abs((index % columns) - goalColumn);
      const dr = Math.abs(Math.floor(index / columns) - goalRow);
      return Math.max(dc, dr) + 0.414 * Math.min(dc, dr);
    };

    // A small binary heap of [priority, cell]
    const heap = [[estimate(start), start]];
    const push = (item) => {
      let i = heap.push(item) - 1;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= item[0]) break;
        heap[i] = heap[up];
        i = up;
      }
      heap[i] = item;
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let child = i * 2 + 1;
          if (child >= heap.length) break;
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child += 1;
          if (heap[child][0] >= last[0]) break;
          heap[i] = heap[child];
          i = child;
        }
        heap[i] = last;
      }
      return top;
    };

    visited[start] = search;
    cost[start] = 0;
    parent[start] = -1;
    while (heap.length) {
      const [priority, current] = pop();
      if (current === goal) break;
      if (priority > cost[current] + estimate(current) + 0.001) continue; // an outdated entry
      const column = current % columns;
      const row = Math.floor(current / columns);
      for (const [dc, dr, length] of STEPS) {
        const c = column + dc;
        const r = row + dr;
        if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
        const next = r * columns + c;
        if (!open[next]) continue;
        // Do not cut across the corner of an obstacle
        if (dc && dr && (!open[row * columns + c] || !open[r * columns + column])) continue;
        const total = cost[current] + length;
        if (visited[next] === search && total >= cost[next]) continue;
        visited[next] = search;
        cost[next] = total;
        parent[next] = current;
        push([total + estimate(next), next]);
      }
    }
    if (visited[goal] !== search) return null;

    const cells = [];
    for (let index = goal; index !== -1; index = parent[index]) cells.push(centre(index));
    cells.reverse();
    // Keep only the corners
    const path = [];
    let anchor = cells[0];
    for (let i = 2; i < cells.length; i += 1) {
      if (!canWalk(anchor, cells[i])) {
        anchor = cells[i - 1];
        path.push(anchor);
      }
    }
    path.push(cells.at(-1));
    return path;
  }

  return { findPath, canWalk, isOpen, nearestPoint: (x, z) => { const i = nearestOpen(x, z); return i < 0 ? null : centre(i); } };
}
