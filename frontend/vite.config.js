import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const backend = 'http://localhost:4000';

// /todos is both a SPA page and an API endpoint (see vercel.json and nginx.conf):
// only requests that ask for JSON go to the backend; a page load gets index.html.
const isTodosPageRequest = (req) =>
  /^\/todos(\?|$)/.test(req.url ?? '') && !/application\/json/i.test(req.headers.accept ?? '');

export default defineConfig({
  plugins: [react()],
  server: {
    // Dev only: the dev server proxies API calls to the Express backend on :4000.
    // In dev, api.js calls VITE_API_URL (default http://localhost:4000) directly, so the
    // proxy matters when VITE_API_URL is set to "" (same-origin through Vite).
    // Production builds always call the same origin and ignore VITE_API_URL.
    proxy: {
      '/auth': backend,
      '/todos': {
        target: backend,
        bypass: (req) => (isTodosPageRequest(req) ? '/index.html' : undefined),
      },
      '/api': backend,
    },
  },
});
