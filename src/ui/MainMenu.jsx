import { Crosshair, Download, Play, Settings, Swords, Trophy } from 'lucide-react';
import { MODES } from '../../shared/matchRules.js';
import { useProgress } from '@react-three/drei';
import Button from '../components/Button.jsx';
import LockNotice from '../components/LockNotice.jsx';
import Segmented from '../components/Segmented.jsx';
import { startMatch } from '../hooks/useMatchControl.js';
import { needsHomeScreenHelp, useInstall } from '../hooks/useInstall.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

const CONTROLS = [
  ['W A S D', 'Move'], ['Left click', 'Fire'], ['Right click', 'Aim'], ['R', 'Reload'], ['1 2 or Q', 'Switch weapon'],
  ['Shift', 'Sprint'], ['C', 'Crouch'], ['Space', 'Jump'], ['V', 'First or third person'], ['Tab', 'Scores'], ['Esc', 'Pause'],
];
const SKILLS = [['recruit', 'Recruit'], ['regular', 'Regular'], ['veteran', 'Veteran']];

const VIEWS = [['first', 'First person'], ['third', 'Third person']];

const usesTouch = window.matchMedia('(pointer: coarse)').matches;

export default function MainMenu() {
  const { openPanel } = useGameStore.getState();
  const ready = useGameStore((state) => state.assetsReady);
  const { difficulty, view, update } = useSettingsStore();
  const install = useInstall();
  const progress = useProgress((state) => Math.round(state.progress));
  const { seconds, scoreLimit } = MODES.team;
  return (
    <div className="absolute inset-0 overflow-y-auto bg-linear-to-r from-ink via-ink/70 via-40% to-transparent to-75%">
      <div className="menu-column flex min-h-full max-w-xl flex-col justify-center gap-4 px-8 py-4 sm:px-12 short:max-w-3xl short:gap-2.5">
        <header>
          <h1 className="font-logo text-5xl leading-none lg:text-7xl short:text-4xl">
            NICANOR
            <br />
            FORCE
          </h1>
          <p className="mt-2 text-xl font-semibold tracking-widest text-signal short:mt-0.5 short:text-base">TACTICAL FPS</p>
        </header>

        <nav className="flex w-80 max-w-full flex-col gap-2.5 short:grid short:w-[34rem] short:grid-cols-2 short:gap-x-4 short:gap-y-1.5">
          <Button variant="primary" className="min-h-14 text-2xl short:min-h-full" onClick={() => startMatch('team')} disabled={!ready}>
            <Play size={22} aria-hidden /> {ready ? 'Play 5v5' : `Loading ${progress}%`}
          </Button>
          <Segmented legend={<span className="text-base text-steel">Enemy skill</span>} name="difficulty" options={SKILLS} value={difficulty} onChange={(value) => update({ difficulty: value })} />
          <Segmented legend={<span className="text-base text-steel">Camera</span>} name="view" options={VIEWS} value={view} onChange={(value) => update({ view: value })} />
          <div className="mt-1 grid grid-cols-2 gap-2.5 short:mt-0 short:gap-1.5">
            <Button className="px-3" onClick={() => openPanel('loadout')}><Swords size={19} aria-hidden /> Loadout</Button>
            <Button className="px-3" onClick={() => startMatch('range')} disabled={!ready}><Crosshair size={19} aria-hidden /> Practice</Button>
            <Button className="px-3" onClick={() => openPanel('leaderboard')}><Trophy size={19} aria-hidden /> Leaderboard</Button>
            <Button className="px-3" onClick={() => openPanel('settings')}><Settings size={19} aria-hidden /> Settings</Button>
          </div>
          <LockNotice />
        </nav>

        <div className="text-steel">
          <p className="mb-2 text-lg text-white">
            You and four teammates against five enemies. First to {scoreLimit} takedowns, or the lead after {seconds / 60} minutes, wins.
          </p>
          {usesTouch ? (
            <p className="text-base">Left thumb moves. Right thumb looks around. Push the stick past its edge to sprint.</p>
          ) : (
            <dl className="flex flex-wrap gap-x-5 gap-y-0.5 text-base">
              {CONTROLS.map(([key, action]) => (
                <div key={key} className="flex gap-1.5">
                  <dt className="font-semibold text-white">{key}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          )}
          {install && <Button className="mt-3" onClick={install}><Download size={19} aria-hidden /> Install app</Button>}
          {needsHomeScreenHelp && <p className="mt-2 text-base">For full screen, tap Share, then Add to Home Screen.</p>}
        </div>
      </div>
    </div>
  );
}
