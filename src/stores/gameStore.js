import { create } from 'zustand';

// Holds only what the interface shows. Values that change every frame (positions, velocity,
// recoil) live in game/session.js so React does not re-render 60 times a second.
// systems/GameLoop.jsx copies changes from the session to here.
const freshMatch = () => ({
  timeLeft: 0,
  countdown: 0,
  teamScore: [0, 0],
  score: 0,
  takedowns: 0,
  headshots: 0,
  deaths: 0,
  shotsFired: 0,
  shotsHit: 0,
  weapon: '',
  ammo: 0,
  reserve: 0,
  reloading: false,
  aiming: false,
  scoped: false,
  health: 100,
  armor: 50,
  alive: true,
  respawnIn: 0,
  takenDownBy: null, // { name, weapon }
  hit: null, // latest hit: { id, zone, takedown }
  popup: null, // latest takedown by the player: { id, zone }
  hurts: [], // recent damage: { id, angle }
  feed: [], // latest takedowns by anyone, newest first
});

export const useGameStore = create((set) => ({
  phase: 'menu', // menu | playing | paused | gameover
  panel: null, // null | loadout | leaderboard | settings | touch
  mode: 'team',
  matchId: null, // a new value tells the 3D view to rebuild the soldiers
  pending: null, // the match to start once the browser captures the mouse
  assetsReady: false,
  lockFailed: false,
  // How the player is controlling the game: mouse (captured), touch, or free (a mouse that
  // could not be captured, because the page is shown inside another page)
  control: 'mouse',
  touchAim: false,
  touchCrouch: false,
  showScores: false,
  ...freshMatch(),

  setPhase: (phase) => set({ phase, panel: null, lockFailed: false, showScores: false }),
  openPanel: (panel) => set({ panel }),
  setLockFailed: (lockFailed) => set({ lockFailed }),
  resetMatch: (mode, matchId) => set({ ...freshMatch(), mode, matchId }),
}));
