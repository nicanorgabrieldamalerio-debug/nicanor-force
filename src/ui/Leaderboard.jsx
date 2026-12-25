import { useCallback, useEffect, useState } from 'react';
import Button from '../components/Button.jsx';
import Overlay from '../components/Overlay.jsx';
import Segmented from '../components/Segmented.jsx';
import { fetchLeaderboard, isPreview } from '../services/api.js';
import { useGameStore } from '../stores/gameStore.js';

function ScoreTable({ scores }) {
  return (
    <div className="mb-6 max-h-[55vh] overflow-auto">
      <table className="w-full text-left text-xl">
        <thead className="sticky top-0 bg-panel text-base text-steel">
          <tr>
            <th className="py-2 pr-3 font-medium">Rank</th>
            <th className="pr-3 font-medium">Player</th>
            <th className="pr-3 text-right font-medium">Score</th>
            <th className="pr-3 text-right font-medium">Takedowns</th>
            <th className="pr-3 text-right font-medium">Headshots</th>
            <th className="pr-3 text-right font-medium">Accuracy</th>
          </tr>
        </thead>
        <tbody>
          {scores.map((row, index) => (
            <tr key={row.id} className="border-t border-line">
              <td className="py-1.5 pr-3 tabular-nums">{index + 1}</td>
              <td className="pr-3 font-semibold break-words">{row.playerName}</td>
              <td className="pr-3 text-right font-bold tabular-nums">{row.score}</td>
              <td className="pr-3 text-right tabular-nums">{row.takedowns}</td>
              <td className="pr-3 text-right tabular-nums">{row.headshots}</td>
              <td className="pr-3 text-right tabular-nums">
                {row.shotsFired ? Math.round((row.shotsHit / row.shotsFired) * 100) : 0}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Leaderboard() {
  const openPanel = useGameStore((state) => state.openPanel);
  const [mode, setMode] = useState(useGameStore.getState().mode);
  const [scores, setScores] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(() => {
    let current = true; // ignore a slow reply after the player picks another mode
    setError(null);
    setScores(null);
    fetchLeaderboard(mode).then(
      (rows) => current && setScores(rows),
      (problem) => current && setError(problem.message),
    );
    return () => { current = false; };
  }, [mode]);
  useEffect(load, [load]);

  return (
    <Overlay title="Leaderboard" wide>
      <div className="mb-5 max-w-xs">
        <Segmented legend={<span className="sr-only">Game mode</span>} name="board" options={[['team', '5v5'], ['range', 'Practice']]} value={mode} onChange={setMode} />
      </div>
      {error && (
        <div role="alert" className="mb-6 text-xl">
          <p className="text-danger">{error}</p>
          {!isPreview && <p className="mt-1 text-steel">Check that PostgreSQL is running and that you ran npm run db:setup.</p>}
        </div>
      )}
      {!error && !scores && <p className="mb-6 text-xl text-steel">Loading scores</p>}
      {scores?.length === 0 && <p className="mb-6 text-xl">No scores yet. Play a match and save the first one.</p>}
      {scores?.length > 0 && <ScoreTable scores={scores} />}
      <div className="flex gap-3">
        <Button variant="primary" onClick={() => openPanel(null)}>Back</Button>
        {error && !isPreview && <Button onClick={load}>Try again</Button>}
      </div>
    </Overlay>
  );
}
