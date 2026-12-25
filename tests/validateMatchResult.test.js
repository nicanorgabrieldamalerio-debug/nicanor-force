import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateMatchResult } from '../server/services/validateMatchResult.js';

const good = {
  matchId: '3f2b8c1e-5a7d-4e21-9b1c-0d6e8f7a1234',
  playerName: 'Niño',
  mode: 'team',
  won: true,
  deaths: 3,
  takedowns: 5,
  headshots: 2,
  shotsFired: 40,
  shotsHit: 14,
};

test('the server calculates the score itself', () => {
  const { value } = validateMatchResult({ ...good, score: 999999 });
  assert.equal(value.score, 600);
});

test('impossible or malformed results are rejected', () => {
  const bad = [
    null,
    { ...good, matchId: '1' },
    { ...good, playerName: ' ' },
    { ...good, playerName: '<script>' },
    { ...good, mode: 'ranked' },
    { ...good, mode: 'toString' },
    { ...good, won: 'yes' },
    { ...good, deaths: -1 },
    { ...good, takedowns: 41, shotsHit: 41, shotsFired: 90 },
    { ...good, takedowns: 1.5 },
    { ...good, takedowns: '5' },
    { ...good, headshots: 6 },
    { ...good, takedowns: 15 },
    { ...good, shotsHit: 41 },
    { ...good, shotsFired: 50000 },
  ];
  for (const body of bad) assert.ok(validateMatchResult(body).error, JSON.stringify(body));
});
