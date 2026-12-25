import { barrier, block, container, crate, drum, sandbags, toColliders, trafficCone, tube, tyreStack } from './blocks.js';

// DOCKYARD 7: the 5v5 map. Three lanes run between the two bases:
//   north = container alley, middle = warehouse, south = open quay beside the water.
// The west half is written out, then copied with a half turn to make the east half,
// so neither team has an advantage. Base centres are at x = -31 and x = +31.

const HALF_X = 35;
const HALF_Z = 25;

const SWAP = { blue: 'rust', rust: 'blue' };
const turn = (item) => ({ ...item, kind: SWAP[item.kind] ?? item.kind, x: -item.x, z: -item.z });
const bothSides = (items) => [...items, ...items.map(turn)];

// A flatbed truck pointing along x. dir = 1 faces right.
const truck = (x, z, dir) => [
  block('dark', x - dir * 1.2, z, [7.2, 0.3, 1.1], { y: 0.62 }),
  block('olive', x - dir * 1.3, z, [6.6, 2.1, 2.4], { y: 0.98 }),
  block('white', x + dir * 3.3, z, [1.9, 1.5, 2.3], { y: 0.62 }),
  block('white', x + dir * 3.1, z, [1.5, 0.75, 2.1], { y: 2.12 }),
  block('glass', x + dir * 3.87, z, [0.04, 0.62, 1.8], { y: 2.15, solid: false }),
  ...[-1, 1].flatMap((side) => [
    block('glass', x + dir * 3.15, z + side * 1.06, [1, 0.5, 0.04], { y: 2.2, solid: false }),
    block('lamp', x + dir * 4.27, z + side * 0.8, [0.04, 0.18, 0.32], { y: 1.0, solid: false }),
  ]),
  block('dark', x + dir * 4.28, z, [0.1, 0.35, 2.3], { y: 0.5, solid: false }),
  ...[-3.6, -2.5, 3.1].flatMap((offset) => [-1, 1].map((side) => ({
    ...block('tyre', x + dir * offset, z + side * 0.95, [1, 1, 0.34], { solid: false }), round: 'z',
  }))),
  // Keeps players from crawling underneath
  { ...block('dark', x, z, [8, 0.7, 2]), hidden: true },
];

const lampPost = (x, z, dir) => [
  block('frame', x, z, [0.16, 5.6, 0.16]),
  block('frame', x + dir * 0.7, z, [1.5, 0.1, 0.1], { y: 5.5, solid: false }),
  block('lamp', x + dir * 1.25, z, [0.55, 0.06, 0.24], { y: 5.43, solid: false }),
];

const pallet = (x, z) => [
  block('crate', x, z, [1.3, 0.14, 1.1]),
  block('sack', x, z, [1.2, 0.36, 1], { y: 0.14 }),
  block('sack', x + 0.05, z - 0.03, [1.12, 0.34, 0.94], { y: 0.5 }),
  block('sack', x - 0.04, z + 0.02, [1.02, 0.32, 0.86], { y: 0.84 }),
];

const forklift = (x, z) => [
  block('orange', x + 0.35, z, [1.35, 0.62, 1.0], { y: 0.28, solid: false }),
  block('dark', x + 0.95, z, [0.35, 0.95, 0.96], { y: 0.3, solid: false }),
  block('dark', x + 0.3, z, [0.5, 0.12, 0.5], { y: 0.9, solid: false }),
  block('dark', x + 0.6, z, [0.1, 0.5, 0.5], { y: 0.95, solid: false }),
  ...[-0.42, 0.42].flatMap((side) => [
    block('steel', x - 0.42, z + side * 0.7, [0.1, 2.1, 0.1], { y: 0.1, solid: false }),
    block('dark', x - 0.2, z + side, [0.06, 1.25, 0.06], { y: 0.85, solid: false }),
    block('dark', x + 1.0, z + side, [0.06, 0.9, 0.06], { y: 1.2, solid: false }),
    block('steel', x - 1.0, z + side * 0.6, [1.15, 0.05, 0.12], { y: 0.12, solid: false }),
    tube('tyre', x - 0.15, z + side * 1.12, [0.56, 0.56, 0.2], 'z'),
    tube('tyre', x + 0.85, z + side * 1.12, [0.46, 0.46, 0.2], 'z'),
    tube('steel', x - 0.15, z + side * 1.14, [0.26, 0.26, 0.21], 'z', { y: 0.15 }),
  ]),
  block('steel', x - 0.44, z, [0.06, 0.5, 0.9], { y: 0.3, solid: false }),
  block('dark', x + 0.4, z, [1.35, 0.06, 0.96], { y: 2.08, solid: false }),
  { ...block('orange', x, z, [2.4, 1.15, 1.05]), hidden: true },
];

const shelf = (x, z) => [
  ...[-1.5, 0, 1.5].flatMap((dx) => [-0.34, 0.34].map((dz) => block('orange', x + dx, z + dz, [0.08, 2.9, 0.08], { solid: false }))),
  ...[0.25, 1.25, 2.25].map((y) => block('steel', x, z, [3.1, 0.07, 0.76], { y, solid: false })),
  ...[[-1.05, 0.32, 0.62], [-0.35, 0.32, 0.5], [0.8, 0.32, 0.7], [-0.9, 1.32, 0.55], [0.55, 1.32, 0.66], [1.2, 1.32, 0.42], [-0.4, 2.32, 0.6], [0.9, 2.32, 0.5]]
    .map(([dx, y, size]) => block('crate', x + dx, z, [size, size * 0.8, size * 0.85], { y, solid: false })),
  { ...block('steel', x, z, [3.2, 2.9, 0.8]), hidden: true },
];

// A wooden cable reel lying on its side
const cableDrum = (x, z) => [
  { ...block('crate', x, z, [1.5, 0.09, 1.5]), round: 'y' },
  { ...block('dark', x, z, [1.0, 0.62, 1.0], { y: 0.09 }), round: 'y' },
  { ...block('crate', x, z, [1.5, 0.09, 1.5], { y: 0.71 }), round: 'y' },
];

const planks = (x, z) => [[0, 0.3, 0], [0.22, -0.5, 0.03], [-0.3, 1.1, 0.06]].map(([dx, turnBy, y]) => ({
  ...block('crate', x + dx, z + dx * 0.6, [1.9, 0.035, 0.16], { y, solid: false }), rot: [0, turnBy, 0],
}));

const guardroom = (x, z) => [
  block('concrete', x, z - 2.4, [6, 3, 0.25]),
  block('concrete', x - 2.88, z, [0.25, 3, 4.6]),
  // Doorway facing the quay, window facing the enemy
  block('concrete', x - 1.95, z + 2.4, [2.1, 3, 0.25]),
  block('concrete', x + 1.95, z + 2.4, [2.1, 3, 0.25]),
  block('concrete', x, z + 2.4, [1.8, 0.7, 0.25], { y: 2.3 }),
  block('concrete', x + 2.88, z, [0.25, 1.05, 4.6]),
  block('concrete', x + 2.88, z, [0.25, 0.8, 4.6], { y: 2.2 }),
  block('concrete', x + 2.88, z - 1.7, [0.25, 1.15, 1.2], { y: 1.05 }),
  block('concrete', x + 2.88, z + 1.7, [0.25, 1.15, 1.2], { y: 1.05 }),
  block('frame', x, z, [6.6, 0.22, 5.6], { y: 3 }),
];

// The warehouse: 18 x 13 m, with a wide door on each side
const W = 9;
const D = 6.5;
const warehouse = [
  ...[-1, 1].flatMap((side) => [
    // West and east walls, 4 m doors
    block('brick', side * W, -4.25, [0.35, 5, 4.5]),
    block('brick', side * W, 4.25, [0.35, 5, 4.5]),
    block('brick', side * W, 0, [0.35, 1.8, 4], { y: 3.2 }),
    block('hazard', side * (W + 0.02), 0, [0.36, 0.22, 4], { y: 3.12, solid: false }),
    // North and south walls, with a 3 m door centred at x = side * 3
    block('brick', (side * 3 - 1.5 - W) / 2, side * D, [side * 3 - 1.5 + W, 3, 0.35]),
    block('brick', (side * 3 + 1.5 + W) / 2, side * D, [W - side * 3 - 1.5, 3, 0.35]),
    block('brick', 0, side * D, [18, 2, 0.35], { y: 3 }),
    // Roof with an open skylight along the middle
    block('metal', 0, side * 4.4, [18.8, 0.18, 5], { y: 5 }),
    block('frame', 0, side * 1.95, [18.4, 0.32, 0.18], { y: 4.75, solid: false }),
  ]),
  ...[-6, -2, 2, 6].map((x) => block('frame', x, 0, [0.16, 0.28, 13], { y: 4.7, solid: false })),
  ...[-6, 6].flatMap((x) => [-4.2, 4.2].map((z) => block('frame', x, z, [0.24, 4.7, 0.24]))),
];

const westHalf = [
  // Base: cover right in front of the spawn
  ...barrier(-26, -1.6, 'z'),
  ...barrier(-26, 3.2, 'z'),
  ...container('blue', -27.5, -9, 'z'),
  ...container('blue', -27.5, -9, 'z', 2.6),
  ...guardroom(-26.5, 13.5),
  ...lampPost(-24, 8.5, 1),

  // North lane: container alley
  ...container('olive', -19, -20.5, 'x'),
  ...container('rust', -18, -13, 'x'),
  ...container('blue', -18.4, -13, 'x', 2.6),
  ...container('rust', -9, -18, 'z'),
  ...container('olive', -9.2, -11.4, 'x'),
  crate(-13.4, -22.8), crate(-13.6, -21.5, 0.9), crate(-13.1, -22.6, 0.9, 1.2),
  ...pallet(-13.2, -16.6),
  ...drum('blue', -22.6, -17.2), ...drum('rust', -22.1, -16.6),
  ...barrier(-4, -21.8, 'z'),

  // Middle lane
  ...barrier(-16.5, -3.6, 'z'),
  ...barrier(-14, 3.4, 'z'),
  crate(-19.5, 1.2), crate(-19.5, 2.45), crate(-19.4, 1.8, 1.1, 1.2),
  ...pallet(-12, -7.6),
  ...drum('rust', -10.2, 5.6), ...drum('blue', -10.1, 6.3), ...drum('olive', -10.8, 6),
  ...container('olive', -20.6, 8.6, 'x'),

  // South lane: the quay
  ...truck(-13.5, 14.2, 1),
  ...barrier(-18.5, 20.5, 'z'),
  ...barrier(-8, 20, 'z'),
  crate(-12, 21.8), crate(-13.2, 21.9, 0.9),
  ...pallet(-5.4, 11.2),
  ...container('blue', -2.6, 17.2, 'z'),
  ...lampPost(-7.2, 9.4, -1),

  // Inside the warehouse
  crate(-4.8, 3.2), crate(-4.8, 4.45), crate(-3.5, 4.4, 1), crate(-4.7, 3.8, 1.1, 1.2),
  ...pallet(-5.2, -3.6),
  ...forklift(-1.2, -1.7),
  ...shelf(-6.4, 5.6),
  ...trafficCone(-7.6, -1.9), ...trafficCone(-7.6, 1.9),

  // Clutter along the lanes
  ...sandbags(-22.4, -6.4, 'z'), ...sandbags(-23.6, 6.9, 'z', 4),
  ...tyreStack(-10.4, -8.3), ...tyreStack(-20.4, 21.6, 3), ...tyreStack(-19.6, 22.2, 2),
  ...trafficCone(-17.6, 11.2), ...trafficCone(-9.6, 12.1), ...trafficCone(-22.8, -11.6),
  ...cableDrum(-15.8, -23.4), ...cableDrum(-9.4, 23.2),
  ...planks(-11.9, -13.8), ...planks(-16.6, 6.2),
];

// Around the edge
const perimeter = [
  // North: brick storehouses with roller doors
  block('brick', 0, -HALF_Z - 0.5, [HALF_X * 2 + 2, 7, 1]),
  block('frame', 0, -HALF_Z - 0.45, [HALF_X * 2 + 2, 0.3, 1.3], { y: 7, solid: false }),
  ...[-28, -14, 0, 14, 28].flatMap((x) => [
    block('metal', x, -HALF_Z + 0.02, [4.2, 3.6, 0.1], { solid: false }),
    block('hazard', x, -HALF_Z + 0.03, [4.6, 0.25, 0.14], { y: 3.6, solid: false }),
    ...[-5.2, 5.2].map((offset) => block('glass', x + offset, -HALF_Z + 0.02, [2.2, 1.1, 0.08], { y: 4.6, solid: false })),
    ...[-5.2, 5.2].map((offset) => block('concrete', x + offset, -HALF_Z + 0.05, [2.6, 0.14, 0.24], { y: 4.44, solid: false })),
  ]),
  // Pipes, drains, window bars and wall units on the storehouses
  ...[1.1, 1.32].map((y) => tube('steel', 0, -HALF_Z + 0.16, [HALF_X * 2, 0.12, 0.12], 'x', { y: y + 4.95 })),
  ...[-21, -7, 7, 21].flatMap((x) => [
    tube('dark', x, -HALF_Z + 0.14, [0.14, 7, 0.14], 'y'),
    ...[1, 3, 5].map((y) => block('steel', x, -HALF_Z + 0.1, [0.24, 0.07, 0.2], { y, solid: false })),
    block('white', x + 1.5, -HALF_Z + 0.3, [1, 0.75, 0.5], { y: 3.2, solid: false }),
    tube('dark', x + 1.5, -HALF_Z + 0.56, [0.55, 0.55, 0.03], 'z', { y: 3.3 }),
    block('steel', x - 1.3, -HALF_Z + 0.14, [0.55, 0.8, 0.22], { y: 1.1, solid: false }),
  ]),
  ...[-28, -14, 0, 14, 28].flatMap((x) => [-5.2, 5.2].flatMap((offset) => [-0.55, 0, 0.55].map((bar) => block('dark', x + offset + bar, -HALF_Z + 0.07, [0.05, 1.1, 0.05], { y: 4.6, solid: false })))),
  // West and east walls with base gates
  ...[-1, 1].flatMap((side) => [
    block('concrete', side * (HALF_X + 0.5), 0, [1, 5, HALF_Z * 2 + 2]),
    block('frame', side * (HALF_X + 0.5), 0, [1.2, 0.2, HALF_Z * 2 + 2], { y: 5, solid: false }),
    block('metal', side * (HALF_X - 0.02), 0, [0.1, 3.8, 7], { solid: false }),
    block('hazard', side * (HALF_X - 0.03), 0, [0.14, 0.25, 7.4], { y: 3.8, solid: false }),
  ]),
  // South: a low sea wall. The hidden block stops players from climbing into the water.
  block('concrete', 0, HALF_Z + 0.3, [HALF_X * 2 + 2, 1.0, 0.6]),
  block('hazard', 0, HALF_Z + 0.02, [HALF_X * 2, 0.16, 0.05], { y: 0.84, solid: false }),
  { ...block('concrete', 0, HALF_Z + 0.5, [HALF_X * 2 + 2, 9, 0.8], { y: 1 }), hidden: true },
  ...Array.from({ length: 9 }, (_, i) => ({ ...block('dark', -32 + i * 8, HALF_Z + 0.9, [0.5, 0.7, 0.5], { solid: false }), round: 'y' })),
];

// Warehouse details: drains, wall lamps, meter boxes and a cable tray
const fittings = [-1, 1].flatMap((side) => [
  ...[-6.3, 6.3].map((z) => tube('steel', side * (W + 0.26), z, [0.13, 5, 0.13], 'y')),
  block('concrete', side * W, 0, [0.6, 0.16, D * 2 + 0.5], { y: 0, solid: false }),
  block('dark', side * (W + 0.26), 3.1, [0.18, 0.55, 0.4], { y: 1.3, solid: false }),
  block('frame', side * (W + 0.3), 0, [0.7, 0.08, 4.6], { y: 3.5, solid: false }),
  block('steel', 0, side * (D - 0.3), [17.6, 0.08, 0.24], { y: 3.9, solid: false }),
  ...[-7, -3.5, 3.5, 7].map((x) => block('frame', x, side * (D + 0.22), [0.3, 5, 0.12], { solid: false })),
  block('concrete', side * 0, side * (D + 0.05), [18.3, 0.2, 0.5], { y: 4.98, solid: false }),
]);

// Quay details: tyres hung as fenders, ladders and a handrail
const quay = [
  ...Array.from({ length: 15 }, (_, i) => tube('steel', -33.6 + i * 4.8, HALF_Z + 0.3, [0.06, 0.62, 0.06], 'y', { y: 1 })),
  tube('steel', 0, HALF_Z + 0.3, [HALF_X * 2, 0.06, 0.06], 'x', { y: 1.6 }),
  tube('steel', 0, HALF_Z + 0.3, [HALF_X * 2, 0.045, 0.045], 'x', { y: 1.3 }),
];

// Scenery outside the walls: nobody can reach it
const far = (kind, x, z, size, y = 0) => block(kind, x, z, size, { y, solid: false });
const brace = (x, z, length, y, angle) => ({ ...far('orange', x, z, [length, 0.5, 0.5], y), rot: [0, 0, angle] });
const gantryCrane = (x, z) => [
  ...[-7, 7].flatMap((dx) => [-5, 5].flatMap((dz) => [far('orange', x + dx, z + dz, [1.1, 27, 1.1]), far('dark', x + dx, z + dz, [2.2, 1.4, 1.6])])),
  ...[-5, 5].flatMap((dz) => [
    far('orange', x, z + dz, [15, 1.3, 1], 13), far('orange', x, z + dz, [15, 1, 1], 25.6),
    brace(x - 3.5, z + dz, 13.5, 19.3, 1.05), brace(x + 3.5, z + dz, 13.5, 19.3, -1.05),
    brace(x - 3.6, z + dz, 14, 6.3, -1.02), brace(x + 3.6, z + dz, 14, 6.3, 1.02),
  ]),
  ...[-1.4, 1.4].flatMap((dx) => [far('orange', x + dx, z, [0.6, 0.6, 58], 26.4), far('orange', x + dx, z, [0.6, 0.6, 58], 28.8)]),
  ...Array.from({ length: 15 }, (_, i) => far('orange', x, z - 28 + i * 4, [2.8, 2.6, 0.35], 26.4)),
  ...[-1.4, 1.4].map((dx) => ({ ...far('orange', x + dx, z - 9, [0.35, 0.35, 21], 35), rot: [0.62, 0, 0] })),
  far('orange', x, z - 1, [3.4, 13, 0.9], 28), far('white', x, z + 9, [4, 3, 5], 23), far('glass', x, z + 6.4, [3.6, 1.6, 0.3], 23.6),
];
const scenery = [
  ...gantryCrane(-20, 52), ...gantryCrane(24, 56),
  // A cargo ship
  far('hull', 4, 78, [92, 11, 15], -2), far('white', -34, 78, [9, 15, 12], 9), far('orange', -34, 78, [4, 5, 5], 24),
  ...[12, 15.4, 18.8].map((y) => far('glass', -34, 71.9, [8.2, 1.3, 0.3], y)), far('rust', 4, 78, [92.2, 2.4, 15.2], -2),
  ...Array.from({ length: 24 }, (_, i) => far(['blue', 'rust', 'olive', 'white'][(i * 7) % 4], -20 + (i % 12) * 5.6, 78 + (i % 2) * 4 - 2, [5.3, 2.6 + ((i * 5) % 3) * 2.6, 3.4], 9)),
  // Storehouses and tanks inland
  far('metal', -26, -40, [26, 13, 16]), far('brick', 6, -42, [28, 17, 18]), far('metal', 36, -40, [22, 11, 16]),
  ...[-50, -62].map((x, i) => ({ ...far('white', x, -6 + i * 20, [13, 12, 13]), round: 'y' })),
  ...[50, 63].map((x, i) => ({ ...far('white', x, 8 - i * 22, [13, 14, 13]), round: 'y' })),
  far('concrete', -52, 26, [16, 20, 14]), far('brick', 54, 30, [18, 15, 12]),
  { ...far('concrete', 22, -46, [3, 34, 3]), round: 'y' }, { ...far('rust', 22, -46, [3.1, 2, 3.1], 30), round: 'y' },
];

const blocks = [...warehouse, ...fittings, ...quay, ...bothSides(westHalf), ...perimeter, ...scenery];

const westSpawns = [[-33, -5], [-33, -2.4], [-33, 0], [-33, 2.4], [-33, 5], [-31, -3.6], [-31, 3.6], [-30.8, 7.6]];

// Places bots walk to while they look for enemies
const westPosts = [
  [-24, -4.5], [-22, 4.4], [-23, -22.5], [-15.5, -16.8], [-13, -9.4], [-16, 0], [-12, 1], [-10.6, 10.5],
  [-15.6, 19.5], [-21.5, 18], [-6, 15.5], [-6.2, 0], [-2, 4.8], [-6, -21], [-5.6, -9], [-2.4, -4.4],
];
const middlePosts = [[0, 0.4], [0, -9.5], [0, 9.5], [0, -17.5], [0, 22]];

export const dockyard = {
  id: 'dockyard',
  name: 'Dockyard 7',
  halfX: HALF_X,
  halfZ: HALF_Z,
  blocks,
  colliders: toColliders(blocks),
  spawns: [
    westSpawns.map(([x, z]) => ({ x, z, yaw: -Math.PI / 2 })),
    westSpawns.map(([x, z]) => ({ x: -x, z: -z, yaw: Math.PI / 2 })),
  ],
  posts: [...westPosts, ...westPosts.map(([x, z]) => [-x, -z]), ...middlePosts],
  dummyPoints: [],
  dry: [-W, -D, W * 2, D * 2], // no puddles under the warehouse roof
  water: { x: 0, z: 90, width: 300, depth: 129, y: -1.6 },
  // Painted signs: [text, x, y, z, width, facing yaw]
  signs: [
    ['DOCKYARD 7', 0, 5.7, -HALF_Z + 0.03, 9, 0],
    ['A', -HALF_X + 0.06, 4.4, 0, 1.2, Math.PI / 2],
    ['B', HALF_X - 0.06, 4.4, 0, 1.2, -Math.PI / 2],
    ['07', W + 0.2, 4.2, -4.25, 1.8, Math.PI / 2],
    ['07', -W - 0.2, 4.2, 4.25, 1.8, -Math.PI / 2],
    ['NF', -18.4, 3.9, -11.77, 1.6, 0],
    ['NF', 18.4, 3.9, 11.77, 1.6, Math.PI],
  ],
  skylight: { x: 0, z: 0, width: 15, depth: 3.6, top: 4.9 },
  // Glowing light inside the warehouse: [x, y, z]
  lamps: [[-5, 4.2, 0], [5, 4.2, 0]],
  // Painted ground lines: [x, z, width, depth]
  stripes: [
    [-29, 0, 0.16, 14], [29, 0, 0.16, 14],
    ...Array.from({ length: 12 }, (_, i) => [-33 + i * 6, 23.2, 3, 0.14]),
    [0, 10.2, 12, 0.14], [0, -8.6, 12, 0.14],
  ],
};
