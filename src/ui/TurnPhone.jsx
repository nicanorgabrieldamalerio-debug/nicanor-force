// Shown by CSS only, on touch screens held upright (see styles/index.css)
export default function TurnPhone() {
  return (
    <div className="turn-phone fixed inset-0 z-50 flex-col items-center justify-center gap-5 bg-ink p-8 text-center">
      <svg width="96" height="96" viewBox="0 0 96 96" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
        <rect x="8" y="16" width="34" height="60" rx="5" className="text-steel" stroke="currentColor" strokeDasharray="5 7" />
        <rect x="28" y="46" width="60" height="34" rx="5" fill="#1d6ff2" />
        <path d="M54 16c14 0 22 8 22 20M68 30l8 8 8-8" />
      </svg>
      <p className="text-3xl font-bold">Turn your phone sideways</p>
      <p className="text-xl text-steel">NICANOR FORCE is played in landscape. If the screen does not turn, switch off rotation lock.</p>
    </div>
  );
}
