# Kripex for Windows

The Astro landing page builds to static files under the GitHub Pages base path /aqil-moodle/. Run the following from site/ with Node 24.

```
npm ci
npm run dev
npm run build
npm run preview
```

The desktop build also bundles src/sculpture.js through esbuild. Keep the two Three.js dependencies aligned. The dashboard previews use simulated data. The download buttons fall back to the Windows Actions run until a Kripex release exists. GitHub expires build artifacts, so update the fallback when replacing the preview.

## Layout previews

[Desktop](../docs/kripex/desktop.png) · [Mobile](../docs/kripex/mobile.png) · [Light dashboard](public/light.png) · [Dark dashboard](public/dark.png)
