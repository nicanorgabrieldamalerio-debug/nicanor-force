import { Eye, List, Pause } from 'lucide-react';
import { useMemo, useRef } from 'react';
import { look, press, release, setCrouch, setStick, setTouchAim, swapWeapon, toggleView } from '../../game/player/input.js';
import { useGameStore } from '../../stores/gameStore.js';
import { useSettingsStore } from '../../stores/settingsStore.js';
import TouchIcon from './icons.jsx';
import { CONTROL_NAMES, layoutFrom, placeStyle } from './layout.js';

const ROUND = 'absolute flex touch-none items-center justify-center rounded-full border-2';

function vibrate(time) {
  navigator.vibrate?.(time);
}

// Every finger is tracked on its own: one moves, one looks around, and others press buttons.
export default function TouchControls() {
  const saved = useSettingsStore((state) => state.touchLayout);
  const opacity = useSettingsStore((state) => state.touchOpacity);
  const aiming = useGameStore((state) => state.touchAim);
  const crouching = useGameStore((state) => state.touchCrouch);
  const layout = useMemo(() => layoutFrom(saved), [saved]);
  const fingers = useRef(new Map());
  const base = useRef();
  const knob = useRef();

  const moveStick = (finger, event) => {
    const radius = layout.move.size / 2;
    let x = (event.clientX - finger.x) / radius;
    let y = (finger.y - event.clientY) / radius;
    const length = Math.hypot(x, y);
    // Pushing the stick past its edge, forward, starts a sprint
    const sprint = length > 1.15 && y > 0.75 * length;
    if (length > 1) {
      x /= length;
      y /= length;
    }
    knob.current.style.transform = `translate(${x * radius * 0.72}px, ${-y * radius * 0.72}px)`;
    base.current.classList.toggle('border-signal', sprint);
    if (length < 0.14) setStick(0, 0, false);
    else setStick(x, y, sprint);
  };

  const start = (role) => (event) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const finger = { role, x: event.clientX, y: event.clientY };
    if (role === 'move') {
      const box = base.current.getBoundingClientRect();
      finger.x = box.left + box.width / 2;
      finger.y = box.top + box.height / 2;
      moveStick(finger, event);
    } else if (role === 'fire') {
      press('Mouse0');
      vibrate(8);
    } else if (role === 'jump') press('Space');
    else if (role === 'reload') press('KeyR');
    else if (role === 'aim') setTouchAim(!aiming);
    else if (role === 'crouch') setCrouch(!crouching);
    else if (role === 'swap') swapWeapon();
    fingers.current.set(event.pointerId, finger);
  };

  const move = (event) => {
    const finger = fingers.current.get(event.pointerId);
    if (!finger) return;
    if (finger.role === 'move') {
      moveStick(finger, event);
      return;
    }
    // Sliding from any button also turns the view, so the player can fire and aim with one thumb
    look(event.clientX - finger.x, event.clientY - finger.y, true);
    finger.x = event.clientX;
    finger.y = event.clientY;
  };

  const end = (event) => {
    const finger = fingers.current.get(event.pointerId);
    if (!finger) return;
    fingers.current.delete(event.pointerId);
    if (finger.role === 'move') {
      setStick(0, 0, false);
      knob.current.style.transform = '';
      base.current.classList.remove('border-signal');
    } else if (finger.role === 'fire') release('Mouse0');
    else if (finger.role === 'jump') release('Space');
    else if (finger.role === 'reload') release('KeyR');
  };

  const handlers = (role) => ({ onPointerDown: start(role), onPointerMove: move, onPointerUp: end, onPointerCancel: end });
  const active = { aim: aiming, crouch: crouching };
  const { setPhase } = useGameStore.getState();
  const small = 'pointer-events-auto flex size-11 items-center justify-center bg-ink/65';

  return (
    <div className="safe-area pointer-events-auto absolute inset-0 touch-none" {...handlers('look')}>
      <div className="relative h-full w-full" style={{ opacity: opacity / 100 }}>
        <div ref={base} role="img" aria-label={CONTROL_NAMES.move} className={`${ROUND} border-white/50 bg-ink/40`} style={placeStyle(layout.move)} {...handlers('move')}>
          <span ref={knob} className="pointer-events-none block size-[42%] rounded-full bg-white/80" />
        </div>
        {Object.entries(layout).map(([id, place]) => id !== 'move' && (
          <button
            key={id}
            type="button"
            aria-label={CONTROL_NAMES[id]}
            aria-pressed={active[id]}
            className={`${ROUND} active:bg-action ${id === 'fire' || active[id] ? 'border-white bg-action/80' : 'border-white/70 bg-ink/55'}`}
            style={placeStyle(place)}
            {...handlers(id)}
          >
            <TouchIcon id={id} size={Math.round(place.size * 0.46)} />
          </button>
        ))}
      </div>
      <div className="safe-corner absolute flex gap-2">
        <button type="button" aria-label="Scores" className={small} onPointerDown={(event) => { event.stopPropagation(); useGameStore.setState((state) => ({ showScores: !state.showScores })); }}><List size={22} aria-hidden /></button>
        <button type="button" aria-label="Switch between first and third person" className={small} onPointerDown={(event) => { event.stopPropagation(); toggleView(); }}><Eye size={22} aria-hidden /></button>
        <button type="button" aria-label="Pause" className={small} onPointerDown={(event) => event.stopPropagation()} onClick={() => setPhase('paused')}><Pause size={22} aria-hidden /></button>
      </div>
    </div>
  );
}
