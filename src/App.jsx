import { useEffect } from 'react';
import GameCanvas from './game/GameCanvas.jsx';
import { useMatchControl } from './hooks/useMatchControl.js';
import { useGameStore } from './stores/gameStore.js';
import MainMenu from './ui/MainMenu.jsx';
import Hud from './ui/Hud.jsx';
import PauseMenu from './ui/PauseMenu.jsx';
import GameOver from './ui/GameOver.jsx';
import Leaderboard from './ui/Leaderboard.jsx';
import Loadout from './ui/Loadout.jsx';
import Settings from './ui/Settings.jsx';
import TouchEditor from './ui/touch/TouchEditor.jsx';
import TurnPhone from './ui/TurnPhone.jsx';

const SCREENS = { menu: MainMenu, playing: Hud, paused: PauseMenu, gameover: GameOver };
const PANELS = { loadout: Loadout, leaderboard: Leaderboard, settings: Settings, touch: TouchEditor };

export default function App() {
  const phase = useGameStore((state) => state.phase);
  const panel = useGameStore((state) => state.panel);
  useMatchControl();

  // Escape closes an open panel.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') useGameStore.getState().openPanel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const Screen = PANELS[panel] ?? SCREENS[phase];
  return (
    <main className="relative h-full w-full">
      <GameCanvas />
      <Screen />
      <TurnPhone />
    </main>
  );
}
