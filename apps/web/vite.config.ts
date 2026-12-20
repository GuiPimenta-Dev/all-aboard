import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// O web app conversa com a API por /api (decisão 63). API_PORT muda por Instalação.
const api = `http://127.0.0.1:${process.env.API_PORT ?? 3000}`;

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: { '/api': { target: api, rewrite: (p) => p.replace(/^\/api/, '') } },
  },
});
