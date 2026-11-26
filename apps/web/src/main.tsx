import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
// Side-effect import: initializes Firebase once, before any screen asks for it.
import './firebase/app.ts';
import './index.css';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('index.html is missing the #root element');
}

// Registered in production builds only. In development a service worker serves stale
// assets and makes every change look like it did not apply, which costs more time than
// it saves.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      // An unregistered worker means no offline shell, which is worth knowing about but
      // must never stop the app loading.
      console.error('Service worker registration failed', error);
    });
  });
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
