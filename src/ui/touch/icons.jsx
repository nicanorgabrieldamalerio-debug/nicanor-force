const PATHS = {
  fire: <><path d="M9 21V9c0-3 1.4-5.5 3-7 1.6 1.5 3 4 3 7v12zM9 17h6" /></>,
  aim: <><circle cx="12" cy="12" r="7" /><path d="M12 2v6M12 16v6M2 12h6M16 12h6" /></>,
  reload: <><path d="M20 12a8 8 0 1 1-2.6-5.9" /><path d="M20 2v5h-5" /></>,
  jump: <path d="M5 13l7-7 7 7M12 6v11M5 21h14" />,
  crouch: <path d="M5 9l7 7 7-7M12 16V4M5 21h14" />,
  swap: <path d="M4 8h14l-4-4M20 16H6l4 4" />,
};

export default function TouchIcon({ id, size }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {PATHS[id]}
    </svg>
  );
}
