// Shared pieces for building maps as plain data. Units are metres, y = height off the ground.
// kind picks the material (see MapView.jsx). size = [width, height, depth].
// y is the height of the bottom of the block. solid: false = decoration only.

export const block = (kind, x, z, size, { y = 0, solid = true } = {}) => ({ kind, x, y, z, size, solid });

export const container = (kind, x, z, along, y = 0) => {
  const [w, h, d] = along === 'x' ? [6.1, 2.6, 2.4] : [2.4, 2.6, 6.1];
  const parts = [block(kind, x, z, [w, h, d], { y })];
  // Steel corner posts and rails
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(block('frame', x + (sx * w) / 2, z + (sz * d) / 2, [0.16, h, 0.16], { y, solid: false }));
    }
  }
  for (const level of [y, y + h - 0.14]) {
    for (const side of [-1, 1]) {
      parts.push(block('frame', x, z + (side * d) / 2, [w, 0.14, 0.12], { y: level, solid: false }));
      parts.push(block('frame', x + (side * w) / 2, z, [0.12, 0.14, d], { y: level, solid: false }));
    }
  }
  // Door bars on both ends
  for (const end of [-1, 1]) {
    for (const bar of [-0.7, -0.35, 0.35, 0.7]) {
      parts.push(along === 'x'
        ? block('steel', x + end * (w / 2 + 0.03), z + bar, [0.05, h - 0.3, 0.05], { y: y + 0.15, solid: false })
        : block('steel', x + bar, z + end * (d / 2 + 0.03), [0.05, h - 0.3, 0.05], { y: y + 0.15, solid: false }));
    }
  }
  return parts;
};

export const crate = (x, z, size = 1.2, y = 0) => block('crate', x, z, [size, size, size], { y });

// Concrete road barrier: a wide foot with a narrower top
export const barrier = (x, z, along) => {
  const shape = (length, thickness, height) =>
    along === 'x' ? [length, height, thickness] : [thickness, height, length];
  return [
    block('barrier', x, z, shape(3, 0.62, 0.3)),
    block('barrier', x, z, shape(3, 0.34, 0.75), { y: 0.3 }),
  ];
};

// Lying or standing cylinder. round = its direction, top = width at the far end (1 = the same)
export const tube = (kind, x, z, size, round, options = {}) => ({ ...block(kind, x, z, size, { solid: false, ...options }), round, top: options.top });

export const drum = (kind, x, z) => [
  { ...block(kind, x, z, [0.6, 0.9, 0.6]), round: 'y' },
  ...[0, 0.29, 0.58, 0.87].map((y) => tube('steel', x, z, [0.63, 0.03, 0.63], 'y', { y })),
];

export const tyreStack = (x, z, count = 4) => Array.from({ length: count }, (_, i) => [
  { ...block('tyre', x + Math.sin(i * 2.4) * 0.05, z + Math.cos(i * 1.7) * 0.05, [0.92, 0.24, 0.92], { y: i * 0.24 }), round: 'y' },
  tube('dark', x, z, [0.5, 0.245, 0.5], 'y', { y: i * 0.24 }),
]).flat();

export const trafficCone = (x, z) => [
  block('dark', x, z, [0.36, 0.04, 0.36], { solid: false }),
  tube('cone', x, z, [0.27, 0.56, 0.27], 'y', { y: 0.03, top: 0.18 }),
  tube('white', x, z, [0.2, 0.09, 0.2], 'y', { y: 0.27, top: 0.82 }),
];

// A low wall of sandbags, 3 layers high
export const sandbags = (x, z, along, count = 5) => {
  const bags = [];
  for (let layer = 0; layer < 3; layer += 1) {
    for (let i = 0; i < count - (layer === 2 ? 1 : 0); i += 1) {
      const offset = (i - (count - 1) / 2) * 0.62 + (layer % 2 ? 0.16 : 0) + (layer === 2 ? 0.3 : 0);
      const tilt = Math.sin(i * 5 + layer * 3) * 0.07;
      bags.push({
        ...block('sack', x + (along === 'x' ? offset : 0), z + (along === 'z' ? offset : 0), along === 'x' ? [0.66, 0.27, 0.46] : [0.46, 0.27, 0.66], { y: layer * 0.25, solid: false }),
        rot: [0, tilt, 0],
      });
    }
  }
  const length = count * 0.62 + 0.1;
  bags.push({ ...block('sack', x, z, along === 'x' ? [length, 0.76, 0.46] : [0.46, 0.76, length]), hidden: true });
  return bags;
};

export const toColliders = (blocks) =>
  blocks
    .filter((item) => item.solid)
    .map(({ x, y, z, size: [w, h, d] }) => ({
      min: [x - w / 2, y, z - d / 2],
      max: [x + w / 2, y + h, z + d / 2],
    }));
