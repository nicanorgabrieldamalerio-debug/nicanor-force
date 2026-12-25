import Button from '../components/Button.jsx';
import LockNotice from '../components/LockNotice.jsx';
import Overlay from '../components/Overlay.jsx';
import { resumeMatch, startMatch } from '../hooks/useMatchControl.js';
import { useGameStore } from '../stores/gameStore.js';

export default function PauseMenu() {
  const { mode, openPanel, setPhase } = useGameStore.getState();
  return (
    <Overlay title="Paused">
      <div className="flex flex-col gap-3">
        <Button variant="primary" onClick={resumeMatch}>Resume</Button>
        {mode === 'team' && <Button onClick={() => openPanel('loadout')}>Change loadout</Button>}
        <Button onClick={() => openPanel('settings')}>Settings</Button>
        <Button onClick={() => startMatch(mode)}>Restart match</Button>
        <Button onClick={() => setPhase('menu')}>Quit to menu</Button>
      </div>
      <LockNotice />
    </Overlay>
  );
}
