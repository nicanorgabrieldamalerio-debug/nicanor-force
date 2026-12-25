import { barrier, block, container, crate, drum, sandbags, toColliders, trafficCone, tyreStack } from './blocks.js';

// The training range as plain data. Edit this file to change the map:
// the visuals and the collision are both built from these lists.
// x = right, z = toward the player start.

const ARENA_HALF = 22;

const guardhouse = (x, z) => [
  block('wall', x, z - 2.4, [6, 3, 0.2]),
  block('wall', x - 2.9, z, [0.2, 3, 4.6]),
  block('wall', x + 2.9, z, [0.2, 3, 4.6]),
  // The front has a doorway in the middle
  block('wall', x - 1.95, z + 2.4, [2.1, 3, 0.2]),
  block('wall', x + 1.95, z + 2.4, [2.1, 3, 0.2]),
  block('wall', x, z + 2.4, [1.8, 0.7, 0.2], { y: 2.3 }),
  block('frame', x, z, [6.6, 0.2, 5.6], { y: 3 }),
];

const watchtower = (x, z) => {
  const parts = [
    block('crate', x, z, [3.4, 0.2, 3.4], { y: 4 }),
    block('frame', x, z, [3.9, 0.15, 3.9], { y: 6.9 }),
  ];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(block('frame', x + sx * 1.5, z + sz * 1.5, [0.22, 6.9, 0.22]));
    }
  }
  for (const side of [-1, 1]) {
    parts.push(block('olive', x, z + side * 1.65, [3.4, 1, 0.08], { y: 4.2 }));
    parts.push(block('olive', x + side * 1.65, z, [0.08, 1, 3.4], { y: 4.2 }));
    for (const level of [1.3, 2.7]) {
      parts.push(block('frame', x, z + side * 1.5, [3, 0.1, 0.1], { y: level, solid: false }));
      parts.push(block('frame', x + side * 1.5, z, [0.1, 0.1, 3], { y: level, solid: false }));
    }
  }
  return parts;
};

const edge = ARENA_HALF + 0.5;
const span = ARENA_HALF * 2 + 2;

const blocks = [
  // Outer walls with a steel cap
  ...[-1, 1].flatMap((side) => [
    block('wall', 0, side * edge, [span, 4.5, 1]),
    block('wall', side * edge, 0, [1, 4.5, span]),
    block('frame', 0, side * edge, [span, 0.15, 1.2], { y: 4.5 }),
    block('frame', side * edge, 0, [1.2, 0.15, span], { y: 4.5 }),
  ]),

  ...container('blue', -8, -3, 'z'),
  ...container('rust', 8, -6, 'x'),
  ...container('olive', 9, -6, 'x', 2.6),
  ...container('olive', 13, 6, 'z'),
  ...container('rust', -14, 9, 'x'),
  ...container('blue', -2, -15, 'x'),

  ...guardhouse(15, -16),
  ...watchtower(-17, -17),

  crate(-2.2, 2),
  crate(-3.5, 2.2),
  crate(-2.8, 2.1, 1.1, 1.2),
  crate(-1.1, 2.2, 0.8),
  crate(5, 2.5),
  crate(5.9, 3.6, 0.8),
  crate(-15.5, -4),
  crate(-15.3, -5.4, 0.8),
  crate(17.5, -1.5),
  crate(18.8, -1.6),
  crate(18.1, -1.5, 1.1, 1.2),
  crate(3.5, -11.5),
  crate(-8, 17),

  ...sandbags(-3.6, 13.4, 'x'), ...sandbags(3.8, 13.4, 'x'),
  ...drum('rust', -11, 12), ...drum('blue', -11.7, 12.3), ...tyreStack(19.5, 17), ...tyreStack(-20, -8, 3),
  ...trafficCone(-2.6, 11.6), ...trafficCone(2.7, 11.6), ...trafficCone(6.6, 4.8),

  ...barrier(0, 10, 'x'),
  ...barrier(4.2, 10, 'x'),
  ...barrier(-6, 11, 'z'),
  ...barrier(1, -5, 'z'),
  ...barrier(-12.5, 0, 'x'),
  ...barrier(9, 13, 'x'),
  ...barrier(10, -12, 'z'),
];

// Dummies appear at a random free point from this list.
const dummyPoints = [
  [-2, -8],
  [4, -2],
  [-12, -9],
  [15, -15.5],
  [16, -9.5],
  [-18, 3],
  [-10, 5],
  [1.5, 5.5],
  [16.5, 11],
  [8.5, 7],
  [-18, 15],
  [6, -16.5],
  [-4.5, -18.5],
  [-17, -10],
];

export const trainingRange = {
  id: 'range',
  name: 'Training Range',
  halfX: ARENA_HALF,
  halfZ: ARENA_HALF,
  blocks,
  colliders: toColliders(blocks),
  playerStart: { x: 0, z: 17, yaw: 0 },
  dummyPoints,
  signs: [],
  lamps: [],
  stripes: [[-1.9, 15, 0.14, 9], [1.9, 15, 0.14, 9]],
};
