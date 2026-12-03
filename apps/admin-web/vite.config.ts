import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // Kong's local CORS allowlist includes this origin. Fail clearly instead of
  // silently selecting another port that the browser cannot call.
  server: { port: 5173, strictPort: true },
});
