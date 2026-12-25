import { useState } from 'react';
import { isValidPlayerName } from '../../shared/matchRules.js';
import Button from '../components/Button.jsx';
import LockNotice from '../components/LockNotice.jsx';
import Overlay from '../components/Overlay.jsx';
import { session } from '../game/session.js';
import Scoreboard from './Scoreboard.jsx';
import { startMatch } from '../hooks/useMatchControl.js';
import { isPreview, saveScore } from '../services/api.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';

function SaveScore({ result }) {
  const savedName = useSettingsStore((state) => state.playerName);
  const [name, setName] = useState(savedName);
  const [status, setStatus] = useState('idle'); // idle | saving | saved
  const [error, setError] = useState(null);
  const [rank, setRank] = useState(null);

  async function submit(event) {
    event.preventDefault();
    const playerName = name.trim();
    if (!isValidPlayerName(playerName)) {
      setError('Use 2 to 24 letters, numbers, spaces, _ or - for the name.');
      return;
    }
    setError(null);
    setStatus('saving');
    useSettingsStore.getState().update({ playerName });
    try {
      const saved = await saveScore({ ...result, matchId: session.matchId, playerName });
      setRank(saved.rank);
      setStatus('saved');
    } catch (problem) {
      setError(`${problem.message} Your score is not saved yet.`);
      setStatus('idle');
    }
  }

  if (status === 'saved') {
    return <p className="mb-6 text-xl">Score saved. You are ranked <strong>#{rank}</strong>.</p>;
  }
  return (
    <form onSubmit={submit} className="mb-6">
      <label htmlFor="player-name" className="mb-1 block text-steel">Player name</label>
      <div className="flex gap-3">
        <input
          id="player-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={24}
          autoComplete="off"
          className="min-h-12 min-w-0 flex-1 rounded-sm border border-line bg-ink px-4 text-xl"
        />
        <Button type="submit" disabled={status === 'saving'}>{status === 'saving' ? 'Saving' : 'Save score'}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
    </form>
  );
}

export default function GameOver() {
  const { mode, teamScore, score, takedowns, headshots, deaths, shotsFired, shotsHit, openPanel, setPhase } = useGameStore.getState();
  const [ours, theirs] = teamScore;
  const isTeam = mode === 'team';
  const won = isTeam && ours !== theirs ? ours > theirs : null;
  let title = "Time's up";
  if (isTeam) title = won === null ? 'Draw' : won ? 'Victory' : 'Defeat';
  const accuracy = shotsFired ? Math.round((shotsHit / shotsFired) * 100) : 0;
  const stats = [
    ['Takedowns', takedowns],
    ['Headshots', headshots],
    isTeam ? ['Deaths', deaths] : ['Shots fired', shotsFired],
    ['Accuracy', `${accuracy}%`],
  ];
  return (
    <Overlay title={title} wide={isTeam}>
      {isTeam && (
        <>
          <p className="-mt-4 mb-5 text-2xl tabular-nums"><span className="font-bold text-signal">Nicanor Force {ours}</span><span className="mx-3 text-steel">to</span><span className="font-bold text-enemy">{theirs} Red Talon</span></p>
          <div className="mb-6"><Scoreboard /></div>
        </>
      )}
      <div className={isTeam ? 'grid items-start gap-x-8 sm:grid-cols-2' : ''}>
      <div>
      <p className="mb-5 text-7xl leading-none font-bold tabular-nums">
        {score}
        <span className="ml-3 text-2xl font-medium text-steel">points</span>
      </p>
      <dl className="mb-6 divide-y divide-line border-y border-line">
        {stats.map(([label, value]) => (
          <div key={label} className="flex justify-between py-1.5 text-xl">
            <dt className="text-steel">{label}</dt>
            <dd className="font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      </div>
      <div>
      {!isPreview && <SaveScore result={{ mode, won, takedowns, headshots, deaths, shotsFired, shotsHit }} />}
      <div className="flex flex-col gap-3">
        <Button variant="primary" onClick={() => startMatch(mode)}>Play again</Button>
        <Button onClick={() => { setPhase('menu'); openPanel('leaderboard'); }}>Leaderboard</Button>
        <Button onClick={() => setPhase('menu')}>Main menu</Button>
      </div>
      </div>
      </div>
      <LockNotice />
    </Overlay>
  );
}
