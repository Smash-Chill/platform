import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Single-page app. Cloudflare serves index.html for every path (D-03), so client-side
// routing owns all the routes in ARCHITECTURE.md section 4.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
  build: {
    // The Firestore SDK is one ~780 KB chunk (about 233 KB gzipped) and there is nothing
    // to split inside it. It is loaded on demand with the first screen that reads data,
    // not in the initial bundle, so the warning at 500 KB only reports a fact we have
    // already measured and accepted. Raised rather than ignored, so a *new* oversized
    // chunk still gets noticed.
    //
    // If the public pages ever need to be lighter, the lever is firebase/firestore/lite,
    // which is roughly a third of the size but has no listeners: standings would refresh
    // on page focus instead of live. See docs/HANDOFF.md.
    chunkSizeWarningLimit: 800,
  },
});
