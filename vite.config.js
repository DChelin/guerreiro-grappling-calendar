import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages project-site path. Change to '/' when using a custom domain.
export default defineConfig({
  plugins: [react()],
  base: '/guerreiro-grappling-calendar/',
});