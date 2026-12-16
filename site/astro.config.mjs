// The Kripex website, built to static files for GitHub Pages.
// A project site lives under /aqil-moodle/, so every link and asset goes through import.meta.env.BASE_URL.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://kripex1.github.io',
  base: '/aqil-moodle/',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
});
