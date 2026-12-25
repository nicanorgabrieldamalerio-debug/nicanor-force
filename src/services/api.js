// The playable preview is only the game, with no server behind it
export const isPreview = import.meta.env.VITE_PREVIEW === '1';

async function request(path, options) {
  if (isPreview) throw new Error('This preview has no leaderboard. The full project saves scores.');
  let response;
  try {
    response = await fetch(`/api${path}`, { ...options, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Error('Could not reach the game server.');
  }
  // When Express is not running, Vite's proxy answers with an error that is not JSON.
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(body?.error ?? 'The game server is not running.');
  }
  return body;
}

export const fetchLeaderboard = (mode) =>
  request(`/leaderboard?mode=${encodeURIComponent(mode)}`).then((body) => body.scores);

export const saveScore = (result) =>
  request('/scores', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(result),
  });
