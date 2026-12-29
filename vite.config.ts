import { defineConfig } from 'vite'

// The published site is only the game. Relative paths let it live in a subfolder, as on GitHub Pages.
export default defineConfig({ base: './', build: { rollupOptions: { input: 'game.html' } } })
