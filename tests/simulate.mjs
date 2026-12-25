// Plays 5v5 matches without graphics: node tests/simulate.mjs [matches]
import { resetSession, session, updateClock, updateSession } from '../src/game/session.js';

const matches = Number(process.argv[2] ?? 3);
for (let i = 0; i < matches; i += 1) {
  resetSession({ demo: true });
  const start = performance.now();
  let frames = 0;
  let travelled = 0;
  while (!session.finished) {
    const before = session.soldiers.map(({ position }) => ({ ...position }));
    updateSession({}, 1 / 60);
    updateClock(1 / 60);
    session.events.length = 0;
    session.soldiers.forEach(({ position }, n) => { const d = Math.hypot(position.x - before[n].x, position.z - before[n].z); if (d < 1) travelled += d; });
    frames += 1;
  }
  const seconds = frames / 60;
  console.log(`match ${i + 1}: ${session.teamScore.join(' - ')} in ${seconds.toFixed(0)} s, stuck ${session.stuckCount}, ` +
    `average speed ${(travelled / seconds / 10).toFixed(2)} m/s, ${((performance.now() - start) / frames).toFixed(3)} ms per frame`);
  if (i === 0) for (const s of session.soldiers) console.log(`  ${s.name.padEnd(8)} ${s.primary.padEnd(9)} ${s.takedowns}/${s.deaths} accuracy ${Math.round((s.shotsHit / s.shotsFired) * 100)}%`);
}
