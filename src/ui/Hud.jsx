import { Heart, Shield } from 'lucide-react';
import { HEADSHOT_BONUS, POINTS_PER_TAKEDOWN } from '../../shared/matchRules.js';
import { useGameStore } from '../stores/gameStore.js';
import { useSettingsStore } from '../stores/settingsStore.js';
import Minimap from './Minimap.jsx';
import Scoreboard from './Scoreboard.jsx';
import TouchControls from './touch/TouchControls.jsx';

const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
const TEAM_TEXT = ['text-signal', 'text-enemy'];

function Clock() {
  const mode = useGameStore((state) => state.mode);
  const timeLeft = useGameStore((state) => state.timeLeft);
  const score = useGameStore((state) => state.score);
  const [ours, theirs] = useGameStore((state) => state.teamScore);
  const time = <p className={`px-5 text-3xl font-bold ${timeLeft <= 10 ? 'text-danger' : ''}`}>{formatTime(timeLeft)}</p>;
  return (
    <div className="absolute top-4 left-1/2 flex -translate-x-1/2 items-center bg-ink/70 py-1 tabular-nums">
      {mode === 'team' ? (
        <>
          <p className="w-24 pl-4 text-lg"><span className="mr-2 text-3xl font-bold text-signal">{ours}</span>NF</p>
          {time}
          <p className="w-24 pr-4 text-right text-lg">RT<span className="ml-2 text-3xl font-bold text-enemy">{theirs}</span></p>
        </>
      ) : (
        <>
          {time}
          <p className="border-l border-line px-5 text-xl"><span className="mr-2 text-steel">Score</span><span className="text-2xl font-bold">{score}</span></p>
        </>
      )}
    </div>
  );
}

function Vital({ icon: Icon, label, value, max, color }) {
  return (
    <div className="flex items-center gap-3" role="img" aria-label={`${label} ${value}`}>
      <Icon size={21} className={color} aria-hidden />
      <span className="w-11 text-3xl leading-none font-bold tabular-nums">{value}</span>
      <span className="h-1.5 w-28 bg-white/20">
        <span className="block h-full bg-white transition-[width] duration-150" style={{ width: `${(value / max) * 100}%` }} />
      </span>
    </div>
  );
}

function Vitals() {
  const health = useGameStore((state) => state.health);
  const armor = useGameStore((state) => state.armor);
  return (
    <div className="hud-vitals absolute bottom-5 left-5 space-y-1.5 bg-ink/70 px-4 py-2.5">
      <Vital icon={Heart} label="Health" value={health} max={100} color="text-danger" />
      <Vital icon={Shield} label="Armor" value={armor} max={50} color="text-signal" />
    </div>
  );
}

function Ammo() {
  const weapon = useGameStore((state) => state.weapon);
  const ammo = useGameStore((state) => state.ammo);
  const reserve = useGameStore((state) => state.reserve);
  const reloading = useGameStore((state) => state.reloading);
  let status = weapon;
  if (reloading) status = 'Reloading';
  else if (ammo === 0 && reserve === 0) status = 'Out of ammo';
  return (
    <div className="hud-ammo absolute right-5 bottom-5 bg-ink/70 px-5 py-2 text-right tabular-nums">
      <p className={reloading ? 'text-signal' : 'text-steel'}>{status}</p>
      <p className="leading-none">
        <span className={`text-6xl font-bold ${ammo <= 3 ? 'text-danger' : ''}`}>{ammo}</span>
        <span className="ml-2 text-2xl text-steel">/ {reserve}</span>
      </p>
    </div>
  );
}

function Crosshair() {
  const hit = useGameStore((state) => state.hit);
  const popup = useGameStore((state) => state.popup);
  const aiming = useGameStore((state) => state.aiming);
  const scoped = useGameStore((state) => state.scoped);
  // In first person the weapon's own sight takes over while aiming
  const thirdPerson = useSettingsStore((state) => state.view === 'third');
  return (
    <div className="absolute top-1/2 left-1/2">
      {(!aiming || (thirdPerson && !scoped)) && (
        <div className="crosshair">
          <span />
          <span />
          <span />
          <span />
        </div>
      )}
      {/* The key restarts the animation on every hit */}
      {hit && <div key={hit.id} className={`hit-marker ${hit.takedown ? 'text-danger' : 'text-white'}`} />}
      {popup && (
        <p key={`popup-${popup.id}`} className="takedown-popup absolute top-14 left-0 -translate-x-1/2 text-2xl font-bold whitespace-nowrap">
          {popup.zone === 'head' ? 'Headshot' : 'Takedown'} <span className="text-signal">+{POINTS_PER_TAKEDOWN + (popup.zone === 'head' ? HEADSHOT_BONUS : 0)}</span>
        </p>
      )}
    </div>
  );
}

function TakedownFeed() {
  const feed = useGameStore((state) => state.feed);
  return (
    <ul className="hud-feed absolute top-4 right-5 flex flex-col items-end gap-1">
      {feed.map(({ id, attacker, attackerTeam, victim, victimTeam, weapon, zone, mine }) => (
        <li key={id} className={`feed-line px-3 py-0.5 ${mine ? 'bg-ink/90 outline outline-white/40' : 'bg-ink/60'}`}>
          <span className={`font-semibold ${TEAM_TEXT[attackerTeam]}`}>{attacker}</span>
          <span className="mx-2.5 text-base text-steel">{weapon}{zone === 'head' ? ', headshot' : ''}</span>
          <span className={`font-semibold ${TEAM_TEXT[victimTeam]}`}>{victim}</span>
        </li>
      ))}
    </ul>
  );
}

function DamageView() {
  const health = useGameStore((state) => state.health);
  const hurts = useGameStore((state) => state.hurts);
  return (
    <>
      <div className="low-health absolute inset-0 transition-opacity duration-300" style={{ opacity: Math.max(0, (65 - health) / 65) }} />
      <div className="absolute top-1/2 left-1/2">
        {hurts.map(({ id, angle }) => (
          <div key={id} className="absolute" style={{ transform: `rotate(${angle}rad)` }}><div className="hurt-arc" /></div>
        ))}
      </div>
    </>
  );
}

function Scope() {
  return (
    <div className="scope absolute inset-0">
      <svg viewBox="-100 -100 200 200" className="absolute inset-0 h-full w-full" fill="none" stroke="black" aria-hidden>
        <path d="M-100 0H-14M14 0H100M0 14V100M0-100V-14" strokeWidth="0.45" />
        <path d="M-100 0H-42M42 0H100M0 42V100" strokeWidth="1.6" />
        <path d="M-3 10H3M-2.4 18H2.4M-1.8 26H1.8" strokeWidth="0.4" />
        <circle r="0.7" fill="#ff3b28" stroke="none" />
      </svg>
    </div>
  );
}

function Notice() {
  const countdown = useGameStore((state) => state.countdown);
  const alive = useGameStore((state) => state.alive);
  const respawnIn = useGameStore((state) => state.respawnIn);
  const takenDownBy = useGameStore((state) => state.takenDownBy);
  const mode = useGameStore((state) => state.mode);
  if (countdown > 0) {
    return (
      <div className="absolute inset-x-0 top-[22%] text-center" role="status">
        <p className="text-2xl">{mode === 'team' ? 'Eliminate Red Talon' : 'Hit as many targets as you can'}</p>
        <p className="text-8xl leading-none font-bold">{countdown}</p>
      </div>
    );
  }
  if (alive) return null;
  return (
    <div className="absolute inset-x-0 bottom-[20%] text-center" role="status">
      <p className="text-2xl">Taken down by <strong className="text-enemy">{takenDownBy?.name}</strong> with {takenDownBy?.weapon}</p>
      <p className="mt-1 text-4xl font-bold">Back in {respawnIn}</p>
    </div>
  );
}

export default function Hud() {
  const showScores = useGameStore((state) => state.showScores);
  const scoped = useGameStore((state) => state.scoped);
  const alive = useGameStore((state) => state.alive);
  const mode = useGameStore((state) => state.mode);
  const control = useGameStore((state) => state.control);
  const touch = control === 'touch';
  return (
    <div className={`pointer-events-none absolute inset-0 ${touch ? 'touch-hud' : ''}`}>
      {touch && <TouchControls />}
      {scoped && alive && <Scope />}
      {alive && <DamageView />}
      <div className="hud-safe absolute inset-0">
      <Minimap />
      <Clock />
      <TakedownFeed />
      {alive && <Vitals />}
      {alive && <Ammo />}
      </div>
      {alive && <Crosshair />}
      <Notice />
      {showScores && mode === 'team' && (
        <div className="absolute inset-x-0 top-24 mx-auto max-w-3xl bg-ink/90 p-5 short:top-16 short:p-3"><Scoreboard /></div>
      )}
    </div>
  );
}
