import { useGameStore } from '../stores/gameStore.js';

export default function LockNotice() {
  const failed = useGameStore((state) => state.lockFailed);
  if (!failed) return null;
  return (
    <p role="alert" className="mt-3 text-danger">
      The browser did not capture the mouse. Wait a second, then click again.
    </p>
  );
}
