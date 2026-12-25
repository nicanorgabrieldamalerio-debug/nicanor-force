import { useSyncExternalStore } from 'react';

// Browsers offer to install the game as an app once they are sure it works offline.
let offer = null;
const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  offer = event;
  notify();
});
window.addEventListener('appinstalled', () => {
  offer = null;
  notify();
});

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const installed = window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
// Safari on iPhone and iPad has no install button that a page can show
export const needsHomeScreenHelp = /iPhone|iPad/.test(navigator.userAgent) && !installed && window.self === window.top;

export function useInstall() {
  const available = useSyncExternalStore(subscribe, () => offer);
  if (!available) return null;
  return async () => {
    offer = null;
    notify();
    await available.prompt();
  };
}
