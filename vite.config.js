import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Cloudflare Web Analytics is on for the mutaafaziz.com zone and auto-injects its beacon into
// every HTML response. Path exclusions need a paid plan, so the game's HTML opts out with
// `Cache-Control: no-transform` instead (AGENTS.md §3.3: no analytics). Workers static assets
// read `_headers` from the root of the assets directory (./dist), one level above outDir.
const HEADERS = ['/openaero/', '/openaero/index.html', '/openaero/guide/', '/openaero/guide/index.html']
  .map((path) => `${path}\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n`)
  .join('');

const noAnalyticsHeaders = {
  name: 'no-analytics-headers',
  apply: 'build',
  closeBundle() {
    writeFileSync('dist/_headers', HEADERS);
  },
};

// The start screen's Credits link (ticket 0045) opens credits.html, built from
// public/CREDITS.md: phones show a .md file (text/markdown) as tiny raw text or download it.
// Only what CREDITS.md uses: # headings, - bullets (continued on indented lines), **bold**,
// `code` and bare https links.
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (t) => esc(t)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/`(.+?)`/g, '<code>$1</code>')
  .replace(/(https:\/\/[^\s),]+[^\s),.])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
export function creditsHtml(md) {
  const blocks = md.split(/\n(?=#|- |\n)/).map((b) => b.trim()).filter(Boolean);
  const body = blocks.map((b) => {
    const h = b.match(/^(#{1,3}) (.*)/);
    if (h) return `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`;
    const text = inline(b.replace(/^- /, '').replace(/\s*\n\s*/g, ' '));
    return b.startsWith('- ') ? `<li>${text}</li>` : `<p>${text}</p>`;
  }).join('\n').replace(/(<li>[\s\S]*?<\/li>)(?!\n<li>)/g, '$1</ul>').replace(/(?<!<\/li>\n)<li>/g, '<ul><li>');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>OpenAero DFW credits</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:0 auto;padding:1rem max(1rem,env(safe-area-inset-left));background:#020617;color:#e2e8f0}
a{color:#7dd3fc;overflow-wrap:anywhere}code{font-size:.9em;color:#cbd5e1;overflow-wrap:anywhere}h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:1.6rem;color:#7dd3fc}li{margin:.4rem 0}</style></head>
<body>${body}</body></html>\n`;
}
const creditsPage = {
  name: 'credits-page',
  apply: 'build',
  closeBundle() {
    writeFileSync('dist/openaero/credits.html', creditsHtml(readFileSync('public/CREDITS.md', 'utf8')));
  },
};

// Local /api (0254): `npm run dev` and `npm run preview` serve static files only, so /openaero/api/* fell through
// to the HTML page (a 200 that fetchWeather could not parse) and the console filled with noise that hid real errors.
// These answer the edge Worker's two routes with its empty case (and, 0255, the separate Marquee ads loader): no photoreal key, no reports (labelled scenario
// weather). Dev and preview servers only (`apply: 'serve'`, server hooks alone): nothing reaches dist/, and
// src/worker/ stays the only real /api. Playwright's page.route stubs still win (they answer before the server).
const JSON_TYPE = 'application/json; charset=utf-8';
const API_STUB = {
  '/openaero/api/config': [JSON_TYPE, '{}'],
  '/openaero/api/metar': [JSON_TYPE, '{"metars":[]}'],
  // 0255: index.html's ../ads/v1/ads.js (Marquee, same-origin in production, AGENTS.md invariant 3) has no local server,
  // so it 404'd in every local boot. An empty loader, as tests/e2e/fixtures.js serves: no ads, src/ads.js's no-op path.
  '/ads/v1/ads.js': ['text/javascript; charset=utf-8', ''],
};
// (A block body: a function returned from configureServer would run as Vite's post hook.)
const stubApi = (server) => { server.middlewares.use((req, res, next) => {
  const stub = API_STUB[(req.url || '').split('?')[0]];
  if (stub === undefined) return next();
  res.statusCode = 200;
  res.setHeader('Content-Type', stub[0]);
  res.setHeader('Cache-Control', 'no-store');
  res.end(stub[1]);
}); };
export const apiStub = { name: 'local-api-stub', apply: 'serve', configureServer: stubApi, configurePreviewServer: stubApi };

// Rapier (0043): its glue imports the .wasm as an ES module (`./rapier_wasm3d` → `import * as wasm from
// "./rapier_wasm3d_bg.wasm"`), which neither Vite nor Node loads. Its own import of that file resolves to
// src/world/rapierRaw.js (the same bindings, no .wasm import); physicsWorld.js initRapier instantiates the wasm.
const rapierRaw = fileURLToPath(new URL('./src/world/rapierRaw.js', import.meta.url));
const rapierWasm = {
  name: 'rapier-wasm',
  enforce: 'pre',
  resolveId(source, importer) {
    if (/^\.\/rapier_wasm3d(\.js)?$/.test(source) && importer?.includes('@dimforge/rapier3d')) return rapierRaw;
    return null;
  },
};

// Served at https://mutaafaziz.com/openaero/ — the base path is an invariant (AGENTS.md §3.2).
export default defineConfig({
  base: '/openaero/',
  plugins: [rapierWasm, noAnalyticsHeaders, creditsPage, apiStub],
  // Boot budget (0084): three's prebuilt bundle is one module, so everything any lazy chunk
  // (glTF, 3D tiles) uses from it landed in the boot chunk. Its source is per-file and side-effect
  // free: the same single copy of three, but the bundler can leave the lazy chunks' classes in them.
  // (Don't group three's boot modules into one chunk: rolldown's runtime helpers stay in the entry
  // and the chunks import each other in a cycle; the page throws at boot.)
  // WebGLRenderer's WebXRManager is src/noXr.js, a stand-in with XR off (0174: ~4 kB gz of boot the sim never used);
  // its environments' PMREMGenerator is src/noPmrem.js (0022: the sim sets no env map, ~4 kB gz);
  // its WebGLShadowMap is src/noShadowMap.js (0191: the sim turns no shadow map on).
  resolve: { alias: [
    { find: /^three$/, replacement: fileURLToPath(new URL('./node_modules/three/src/Three.js', import.meta.url)) },
    { find: /^\.\/webxr\/WebXRManager\.js$/, replacement: fileURLToPath(new URL('./src/noXr.js', import.meta.url)) },
    { find: /^\.\.\/\.\.\/extras\/PMREMGenerator\.js$/, replacement: fileURLToPath(new URL('./src/noPmrem.js', import.meta.url)) },
    { find: /^\.\/webgl\/WebGLShadowMap\.js$/, replacement: fileURLToPath(new URL('./src/noShadowMap.js', import.meta.url)) },
  ] },
  build: {
    outDir: 'dist/openaero',
    emptyOutDir: true,
    chunkSizeWarningLimit: 900,
    // No modulepreload polyfill (0243, ~0.35 kB gz of boot): it ran inside the entry, after the boot chunks it would
    // fetch had loaded, and only for browsers without <link rel="modulepreload"> (Safari before 17), where the lazy
    // chunks' dependencies still load through their imports, one after another.
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['tests/unit/**/*.test.js', 'tests/flight/**/*.test.js'],
    // The known-gap ledger (0160): records every it.fails card for scripts/check-gaps.mjs.
    reporters: ['default', './scripts/gap-reporter.mjs'],
    environment: 'node',
    // Rapier runs in Node through the same resolve hook (rapierWasm above), so Vitest must transform it, not externalise it.
    server: { deps: { inline: [/@dimforge\/rapier3d/] } },
  },
});
