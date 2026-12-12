// Bundles src/ into dist/index.html, and copies public/ (the studio's photos and film) beside it.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const r = await build({
  entryPoints: ['src/main.tsx'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
  jsx: 'automatic',
  // Component CSS imported from .tsx files is pulled into the client CSS by index.css instead (one inline stylesheet).
  loader: { '.webp': 'dataurl', '.css': 'empty' },
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
});
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const css = readFileSync('vendor/fullcalendar/fullcalendar.css', 'utf8') + '\n' + readFileSync('src/styles.css', 'utf8');
// The client side is Figma Make's design: its Tailwind CSS, compiled from src/client only.
const clientCss = execFileSync(process.execPath, ['../../node_modules/@tailwindcss/cli/dist/index.mjs', '-i', 'index.css', '--minify'], { cwd: 'src/client', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
// The owner's schedule (Panelo UI, added with shadcn): its own Tailwind build from src/panelo.
const paneloCss = execFileSync(process.execPath, ['../../node_modules/@tailwindcss/cli/dist/index.mjs', '-i', 'index.css', '--minify'], { cwd: 'src/panelo', encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nails Voyage booking</title>
<meta name="description" content="Book a nail appointment with Nails Voyage in Accra.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<!-- The dashboard's fonts load without holding up the booking page. -->
<link href="https://fonts.googleapis.com/css2?family=Anton&family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@300;400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" media="print" onload="this.media='all'">
<style id="css-dash" media="not all">${css}</style>
<style id="css-panelo" media="not all">${paneloCss.replace(/<\/style/gi, '<\\/style')}</style>
<style id="css-client">${clientCss.replace(/<\/style/gi, '<\\/style')}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log('built', (html.length / 1024).toFixed(0) + ' KB');
