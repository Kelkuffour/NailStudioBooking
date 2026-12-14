// Builds two pages: dist/index.html (the client booking site) and dist/admin/index.html (Rose's admin),
// each one file with its own bundle and stylesheet, and copies public/ (the studio's photos) beside them.
import { build } from 'esbuild';
import { writeFileSync, mkdirSync, cpSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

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

const page = ({ title, head = '', css, js }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
${head}<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;

const client = page({
  title: 'Nails Voyage',
  head: '<meta name="description" content="Book a nail appointment with Nails Voyage in Accra.">\n',
  css: tailwind('src/client', 'index.css'),
  js: await bundle('src/main.tsx'),
});
const admin = page({
  title: 'Nails Voyage admin',
  head: [
    '<meta name="robots" content="noindex, nofollow">',
    '<meta name="theme-color" content="#f7f1f2">',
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
const kb = (s) => (s.length / 1024).toFixed(0) + ' KB';
console.log('built', 'client', kb(client), '· admin', kb(admin));
