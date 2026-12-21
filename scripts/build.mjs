// Builds two pages: dist/index.html (the client booking site) and dist/admin/index.html (Rose's admin),
// each one file with its own bundle and stylesheet, and copies public/ (the studio's photos) beside them.
import { build } from 'esbuild';
import { writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const bundle = async (entry) => {
  const r = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    format: 'iife',
    target: 'es2020',
    write: false,
    jsx: 'automatic',
    // Component CSS imported from .tsx files is pulled in by each page's stylesheet instead (one inline stylesheet).
    loader: { '.webp': 'dataurl', '.css': 'empty' },
    // The real database switches on when Vercel (or the shell) provides these. The anon key is
    // public by design: the database's own rules decide what it can do.
    define: {
      'process.env.NODE_ENV': '"production"',
      __SUPABASE_URL__: JSON.stringify(process.env.SUPABASE_URL || ''),
      __SUPABASE_KEY__: JSON.stringify(process.env.SUPABASE_ANON_KEY || ''),
    },
    logLevel: 'warning',
  });
  return r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
};
// Tailwind CSS, compiled from the stylesheet's own folder.
const tailwind = (dir, file) =>
  execFileSync(process.execPath, [new URL('../node_modules/@tailwindcss/cli/dist/index.mjs', import.meta.url).pathname, '-i', file, '--minify'], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    .replace(/<\/style/gi, '<\\/style');

// The stylesheets' Google Fonts @import becomes a <link> in the head, so the font CSS loads in parallel
// with the page instead of only after the inline stylesheet has been read (faster on slow connections).
const FONT_IMPORT = /@import\s*(?:url\()?["']?(https:\/\/fonts\.googleapis\.com\/[^"')]+)["']?\)?\s*;/g;
const sha256 = (text) => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`;

// Content Security Policy for each page. Only the page's own inline script (by its hash) and same-site
// scripts (Vercel Analytics) may run, so injected markup can't run code. Data goes only to this site and
// to Supabase. frame-ancestors can't be set in a <meta>; vercel.json sends it as a header.
const csp = (js) =>
  [
    "default-src 'self'",
    `script-src 'self' ${sha256(js)}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    "media-src 'self'",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
    "manifest-src 'self'",
    "worker-src 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

const page = ({ title, head = '', css: rawCss, js }) => {
  const fonts = [...rawCss.matchAll(FONT_IMPORT)].map((m) => m[1]);
  const css = rawCss.replace(FONT_IMPORT, '');
  const links = [...new Set(fonts)].map((href) => `<link rel="stylesheet" href="${href.replace(/&/g, '&amp;')}">\n`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp(js)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${head}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
${links}<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
};

// Where the site lives, for the link preview (WhatsApp and Instagram need full addresses).
const SITE = (process.env.SITE_URL || 'https://nailsvoyage.vercel.app').replace(/\/$/, '');
const DESCRIPTION = 'Mobile nail technician in Accra: choose your set and book online.';
// Each page has its own icons and home-screen name: wine on cream for clients, cream on wine for Rose.
const icons = (dir, colour) => [
  `<link rel="icon" type="image/png" sizes="32x32" href="${dir}favicon-32.png">`,
  `<link rel="apple-touch-icon" href="${dir}apple-touch-icon.png">`,
  `<link rel="manifest" href="${dir}manifest.webmanifest">`,
  `<meta name="theme-color" content="${colour}">`,
];
const manifest = (name, short, start, colour) =>
  JSON.stringify({
    name, short_name: short, start_url: start, scope: start, display: 'standalone', background_color: colour, theme_color: colour,
    icons: [192, 512].map((n) => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: n === 512 ? 'any maskable' : 'any' })),
  });

const client = page({
  title: 'Nails Voyage · Book your nails in Accra',
  head: [
    `<meta name="description" content="${DESCRIPTION}">`,
    ...icons('/', '#f6f2fb'),
    `<link rel="canonical" href="${SITE}/">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Nails Voyage">',
    '<meta property="og:title" content="Nails Voyage · Book your nails in Accra">',
    `<meta property="og:description" content="${DESCRIPTION}">`,
    `<meta property="og:url" content="${SITE}/">`,
    `<meta property="og:image" content="${SITE}/og.jpg">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Red-heart French tips on almond nails, next to the Nails Voyage name">',
    '<meta name="twitter:card" content="summary_large_image">',
    '',
  ].join('\n'),
  css: tailwind('src/client', 'index.css'),
  js: await bundle('src/main.tsx'),
});
const admin = page({
  title: 'Nails Voyage admin',
  head: [
    '<meta name="robots" content="noindex, nofollow">',
    ...icons('/admin/', '#612b40'),
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-title" content="NV Admin">',
    '',
  ].join('\n'),
  css: tailwind('src/owner', 'admin.css'),
  js: await bundle('src/admin.tsx'),
});

rmSync('dist', { recursive: true, force: true });
mkdirSync('dist/admin', { recursive: true });
cpSync('public', 'dist', { recursive: true });
writeFileSync('dist/index.html', client);
writeFileSync('dist/admin/index.html', admin);
writeFileSync('dist/manifest.webmanifest', manifest('Nails Voyage', 'Nails Voyage', '/', '#f6f2fb'));
writeFileSync('dist/admin/manifest.webmanifest', manifest('Nails Voyage admin', 'NV Admin', '/admin/', '#612b40'));
const kb = (s) => (s.length / 1024).toFixed(0) + ' KB';
console.log('built', 'client', kb(client), '· admin', kb(admin));
