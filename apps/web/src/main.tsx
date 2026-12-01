import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import './index.css';

// Firebase is deliberately *not* imported here.
//
// It is about 300 KB gzipped, and importing it for its side effect pinned it to the
// initial bundle, so every visitor paid for Firestore, the Realtime Database and Auth
// before the first screen rendered. The data modules import it themselves, and every
// screen is loaded on demand, so it now arrives in a shared chunk alongside the first
// screen that actually needs it. That is what Phase 5's "fast on a mid-range phone on
// 4G" requires.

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
