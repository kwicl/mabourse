import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Version affichée dans Réglages : commit déployé (Vercel le fournit), sinon le commit local
function buildVersion() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (sha) return sha.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    return 'local';
  }
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(buildVersion()),
    __APP_BUILT__: JSON.stringify(new Date().toISOString()),
  },
  server: { port: 5173 },
  build: {
    // Bundle unique : un découpage manuel (recharts / react) cassait l'ordre de chargement de React en production.
    // recharts (+ d3) dépasse 500 kB minifié.
    chunkSizeWarningLimit: 900,
  },
});
