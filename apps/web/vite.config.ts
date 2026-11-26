import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Single-page app. Cloudflare serves index.html for every path (D-03), so client-side
// routing owns all the routes in ARCHITECTURE.md section 4.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173 },
});
