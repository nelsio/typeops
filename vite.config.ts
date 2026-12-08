import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { typeopsContent } from './src/content/vite-plugin.ts';

export default defineConfig({
  // Chemins relatifs : le site marche sous /typeops/ (GitHub Pages) comme à la racine (zip de release).
  base: './',
  plugins: [typeopsContent({ dir: 'packs' }), svelte()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
