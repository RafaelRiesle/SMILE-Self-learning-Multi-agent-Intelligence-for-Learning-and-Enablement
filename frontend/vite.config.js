import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// Das Backend läuft lokal auf Port 8000. Über den Proxy liegen Frontend und API auf derselben
// Origin (localhost:5173) – so funktioniert das Login-Cookie ohne CORS-/SameSite-Probleme.
const backend = process.env.SMILE_BACKEND_URL ?? 'http://localhost:8000';
const proxy = { '/api': { target: backend, changeOrigin: false } };

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      // Erlaubt Importe wie "@/components/ui/Button"
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
});
