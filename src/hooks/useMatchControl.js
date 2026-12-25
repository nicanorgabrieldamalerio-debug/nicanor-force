import { useEffect } from 'react';
import { startAudio } from '../game/audio/sound.js';
import { resetSession, session } from '../game/session.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

function beginMatch(mode) {
  const { primary, difficulty, playerName } = useSettingsStore.getState();
  resetSession({ mode, primary, difficulty, playerName });
  useGameStore.getState().resetMatch(mode, session.matchId);
}

function play(control) {
  const { pending, setPhase } = useGameStore.getState();
  if (pending) beginMatch(pending);
  useGameStore.setState({ pending: null, control });
  setPhase('playing');
}

// The last thing that touched the screen decides the controls, so a laptop with
// both a touch screen and a mouse works either way.
let lastPointer = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
window.addEventListener('pointerdown', (event) => { lastPointer = event.pointerType; }, true);

const sideways = window.matchMedia('(orientation: landscape)');

// With a mouse, capturing it runs the game and releasing it (Esc, Alt+Tab) pauses.
// On a touch screen the game runs until the pause button, or until the player leaves the page.
export function useMatchControl() {
  useEffect(() => {
    const pause = () => {
      const { phase, setPhase } = useGameStore.getState();
      if (phase === 'playing') setPhase('paused');
    };
    const onLock = () => {
      if (document.pointerLockElement) play('mouse');
      else pause();
    };
    const onHidden = () => { if (document.hidden) pause(); };
    const onTurn = () => {
      if (!sideways.matches && useGameStore.getState().control === 'touch') pause();
    };
    document.addEventListener('pointerlockchange', onLock);
    document.addEventListener('visibilitychange', onHidden);
    sideways.addEventListener('change', onTurn);
    return () => {
      document.removeEventListener('pointerlockchange', onLock);
      document.removeEventListener('visibilitychange', onHidden);
      sideways.removeEventListener('change', onTurn);
    };
  }, []);
}

async function fillScreen() {
  // iPhones do not allow this in the browser. There, adding the game to the Home Screen does it.
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await screen.orientation.lock('landscape');
  } catch {
    // The game still works: a message asks the player to turn the phone.
  }
}

async function begin() {
  startAudio();
  if (lastPointer !== 'mouse') {
    play('touch');
    fillScreen();
    return;
  }
  try {
    await document.body.requestPointerLock();
  } catch {
    // Inside another page the mouse may never be capturable: play with a free mouse instead.
    if (window.self !== window.top) play('free');
    // Otherwise Chrome is refusing for about a second after Esc. Ask the player to click again.
    else useGameStore.getState().setLockFailed(true);
  }
}

// Both must be called from a click or tap: browsers refuse to capture the mouse otherwise.
export function startMatch(mode) {
  useGameStore.setState({ pending: mode });
  return begin();
}

export function resumeMatch() {
  useGameStore.setState({ pending: null });
  return begin();
}
