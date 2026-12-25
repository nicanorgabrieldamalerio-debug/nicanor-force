import { useGameStore } from '../../stores/gameStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import { session } from '../session.js';
import { MAX_PITCH } from './playerMovement.js';

// Turns the keyboard, mouse and touch controls into one simple "input" object,
// so movement and weapon code never needs to know which one is being used.
export const input = {
  forward: 0,
  right: 0,
  sprint: false,
  jump: false,
  crouch: false,
  fire: false,
  aim: false,
  reload: false,
  weapon: null, // the weapon slot to switch to, cleared by the game loop
};

const RADIANS_PER_PIXEL = 0.0022;
const TOUCH_BOOST = 2.3; // a finger has much less room to move than a mouse
const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'KeyR', 'KeyC', 'KeyQ', 'KeyV', 'Digit1', 'Digit2', 'Tab',
]);
const held = new Set();
const stick = { x: 0, y: 0, sprint: false };
const edge = { x: 0, y: 0 }; // turning while an uncaptured mouse rests at the screen's edge

function refresh() {
  const down = (...codes) => (codes.some((code) => held.has(code)) ? 1 : 0);
  input.forward = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown') + stick.y;
  input.right = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft') + stick.x;
  input.sprint = held.has('ShiftLeft') || stick.sprint;
  input.jump = held.has('Space');
  input.fire = held.has('Mouse0');
  input.aim = held.has('Mouse2');
  input.reload = held.has('KeyR');
  // Jumping or sprinting stands the player up
  if (input.jump || (input.sprint && input.forward > 0)) setCrouch(false);
}

export function setCrouch(crouch) {
  input.crouch = crouch;
  if (useGameStore.getState().touchCrouch !== crouch) useGameStore.setState({ touchCrouch: crouch });
}

export function press(code) {
  held.add(code);
  refresh();
}

export function release(code) {
  held.delete(code);
  refresh();
}

export function setStick(x, y, sprint) {
  Object.assign(stick, { x, y, sprint });
  refresh();
}

export function setTouchAim(aim) {
  useGameStore.setState({ touchAim: aim });
  if (aim) press('Mouse2');
  else release('Mouse2');
}

export function clearInput() {
  held.clear();
  Object.assign(stick, { x: 0, y: 0, sprint: false });
  Object.assign(edge, { x: 0, y: 0 });
  input.weapon = null;
  refresh();
  useGameStore.setState({ showScores: false, touchAim: false });
}

const isPlaying = () => useGameStore.getState().phase === 'playing';

export const swapWeapon = () => { input.weapon = 1 - session.player.gunIndex; };

export function toggleView() {
  const { view, update } = useSettingsStore.getState();
  update({ view: view === 'first' ? 'third' : 'first' });
}

// Turns the player's view by a movement in pixels
export function look(x, y, touch = false) {
  const { player } = session;
  if (!isPlaying() || !player.alive) return;
  // Zooming in slows the view by the same amount
  const zoom = 1 + (player.gun.config.aim.zoom - 1) * player.ads;
  let amount = (RADIANS_PER_PIXEL * useSettingsStore.getState().sensitivity) / zoom;
  // On a touch screen the view slows down over an enemy, which makes small corrections possible
  if (touch) amount *= TOUCH_BOOST * (session.nearEnemy ? 0.5 : 1);
  player.yaw -= x * amount;
  player.pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, player.pitch - y * amount));
}

export function updateEdgeTurn(dt) {
  if (edge.x || edge.y) look(edge.x * 900 * dt, edge.y * 500 * dt);
}

export function listenForInput() {
  const onKeyDown = (event) => {
    const { control, setPhase } = useGameStore.getState();
    if (!isPlaying()) return;
    // A captured mouse is released by the browser on Escape. The other modes need help.
    if (event.code === 'Escape' && control !== 'mouse') setPhase('paused');
    if (!GAME_KEYS.has(event.code)) return;
    event.preventDefault(); // stop Space, Tab and the arrow keys from acting on the page
    if (!event.repeat) {
      if (event.code === 'KeyC') setCrouch(!input.crouch);
      if (event.code === 'KeyV') toggleView();
      if (event.code === 'Digit1') input.weapon = 0;
      if (event.code === 'Digit2') input.weapon = 1;
      if (event.code === 'KeyQ') swapWeapon();
      if (event.code === 'Tab') useGameStore.setState({ showScores: true });
    }
    press(event.code);
  };
  const onKeyUp = (event) => {
    if (event.code === 'Tab') useGameStore.setState({ showScores: false });
    release(event.code);
  };
  // Touch screens also send pretend mouse events, which must not fire the weapon
  const usesMouse = () => isPlaying() && useGameStore.getState().control !== 'touch';
  const onMouseDown = (event) => {
    if (usesMouse() && event.button !== 1) press(`Mouse${event.button}`);
  };
  const onMouseUp = (event) => {
    if (useGameStore.getState().control !== 'touch') release(`Mouse${event.button}`);
  };
  const onWheel = () => {
    if (isPlaying() && session.player.switchLeft <= 0) swapWeapon();
  };
  const onContextMenu = (event) => {
    if (isPlaying()) event.preventDefault();
  };
  const onMouseMove = (event) => {
    if (!usesMouse()) return;
    look(event.movementX, event.movementY);
    if (useGameStore.getState().control === 'free') {
      const side = (at, size) => (at < size * 0.12 ? at / (size * 0.12) - 1 : at > size * 0.88 ? 1 - (size - at) / (size * 0.12) : 0);
      edge.x = side(event.clientX, window.innerWidth);
      edge.y = side(event.clientY, window.innerHeight);
    }
  };
  const onLeave = () => Object.assign(edge, { x: 0, y: 0 });

  const listeners = {
    keydown: onKeyDown, keyup: onKeyUp, mousedown: onMouseDown, mouseup: onMouseUp,
    mousemove: onMouseMove, wheel: onWheel, contextmenu: onContextMenu, blur: clearInput,
  };
  for (const [name, listener] of Object.entries(listeners)) window.addEventListener(name, listener);
  document.documentElement.addEventListener('mouseleave', onLeave);
  return () => {
    for (const [name, listener] of Object.entries(listeners)) window.removeEventListener(name, listener);
    document.documentElement.removeEventListener('mouseleave', onLeave);
  };
}
