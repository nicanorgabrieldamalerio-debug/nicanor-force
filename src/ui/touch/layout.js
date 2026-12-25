// Where each touch control sits. "side" is the screen edge it is measured from, so the
// layout fits wide and narrow phones. x and y are the distance from that edge and from
// the bottom to the middle of the control, in pixels.
export const STANDARD_LAYOUT = {
  move: { side: 'left', x: 108, y: 104, size: 132 },
  fire: { side: 'right', x: 96, y: 116, size: 88 },
  aim: { side: 'right', x: 192, y: 78, size: 62 },
  jump: { side: 'right', x: 60, y: 214, size: 56 },
  reload: { side: 'right', x: 150, y: 188, size: 52 },
  crouch: { side: 'right', x: 268, y: 48, size: 54 },
  swap: { side: 'right', x: 222, y: 150, size: 50 },
};

export const CONTROL_NAMES = {
  move: 'Movement joystick', fire: 'Fire', aim: 'Aim', jump: 'Jump', reload: 'Reload', crouch: 'Crouch', swap: 'Switch weapon',
};

export const SIZE_LIMITS = [44, 180];

// Saved layouts may come from an older version, so missing controls use their standard place
export const layoutFrom = (saved) =>
  Object.fromEntries(Object.entries(STANDARD_LAYOUT).map(([id, place]) => [id, { ...place, ...saved?.[id] }]));

export const placeStyle = ({ side, x, y, size }) => ({
  [side]: x - size / 2,
  bottom: y - size / 2,
  width: size,
  height: size,
});
