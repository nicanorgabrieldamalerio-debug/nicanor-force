import { TEAMS, session } from '../game/session.js';

const COLORS = ['text-signal', 'text-enemy'];

// Both teams with every soldier's results
export default function Scoreboard() {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {TEAMS.map((team, index) => (
        <table key={team.name} className="w-full self-start text-left text-lg tabular-nums">
          <thead>
            <tr className="border-b border-line text-base text-steel">
              <th className={`w-full py-1 text-xl font-bold ${COLORS[index]}`}>{team.name}</th>
              <th className="px-2 text-right font-medium">Score</th>
              <th className="px-2 text-right font-medium">Down</th>
              <th className="pl-2 text-right font-medium">Deaths</th>
            </tr>
          </thead>
          <tbody>
            {session.soldiers
              .filter((soldier) => soldier.team === index)
              .sort((a, b) => b.score - a.score)
              .map((soldier) => (
                <tr key={soldier.id} className={`border-b border-line/60 ${soldier.isPlayer ? 'bg-action/45 font-bold' : ''}`}>
                  <td className="px-1.5 py-1">{soldier.name}{soldier.isPlayer && soldier.name !== 'You' ? ' (you)' : ''}</td>
                  <td className="px-2 text-right">{soldier.score}</td>
                  <td className="px-2 text-right">{soldier.takedowns}</td>
                  <td className="pr-1.5 pl-2 text-right">{soldier.deaths}</td>
                </tr>
              ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}
