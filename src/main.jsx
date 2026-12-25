import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/saira-stencil-one/400.css';
import './styles/index.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Offline play and installing need https (or localhost), and the finished build.
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext && window.self === window.top) {
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      const { active } = await navigator.serviceWorker.ready;
      const files = [window.location.href, ...performance.getEntriesByType('resource').map(({ name }) => name)];
      active.postMessage({ files: files.filter((file) => file.startsWith('http')) });
    } catch (error) {
      console.warn('Offline play is not available:', error.message);
    }
  });
}
