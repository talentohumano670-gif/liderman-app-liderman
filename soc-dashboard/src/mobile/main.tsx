import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import './mobile.css';
import { MobileProvider } from './store';
import MobileApp from './MobileApp';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MobileProvider>
      <MobileApp />
    </MobileProvider>
  </StrictMode>,
);

// Installable + offline shell (not inside the native Android wrapper, which bundles its files).
if ('serviceWorker' in navigator && location.protocol === 'https:' && !('Capacitor' in window)) {
  window.addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
