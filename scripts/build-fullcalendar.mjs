// Builds the FullCalendar bundle the owner dashboard uses, from pinned source commits.
// Output: vendor/fullcalendar/fullcalendar.js (ESM) and fullcalendar.css (core + Breezy theme).
// Run: node scripts/build-fullcalendar.mjs   (needs git and network access to github.com)
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SRC = path.resolve('.vendor-src');
const OUT = path.resolve('vendor/fullcalendar');
const REPOS = [
  ['fullcalendar', 'https://github.com/fullcalendar/fullcalendar.git', '4c1aa07702f76cea681aa4d3849f0c45c20ea124'], // v7.1.5
  ['preact', 'https://github.com/preactjs/preact.git', '389c7bcc5140566f3fbae73cf17edf4ab44f4d96'], // 10.29.8
  ['temporal-polyfill', 'https://github.com/fullcalendar/temporal-polyfill.git', '94555d70421d32e5d52790e409cad5f7349f4ec1'],
];
fs.mkdirSync(SRC, { recursive: true });
for (const [dir, url, sha] of REPOS) {
  const d = path.join(SRC, dir);
  if (!fs.existsSync(d)) {
    execFileSync('git', ['init', '-q', d]);
    execFileSync('git', ['-C', d, 'remote', 'add', 'origin', url]);
  }
  execFileSync('git', ['-C', d, 'fetch', '-q', '--depth', '1', 'origin', sha]);
  execFileSync('git', ['-C', d, 'checkout', '-q', 'FETCH_HEAD']);
}

const FC = `${SRC}/fullcalendar/packages`;
const exts = ['', '.ts', '.tsx', '.js', '.mjs', '/index.ts', '/index.tsx', '/index.js', '/index.mjs'];
const find = (base) => exts.map((e) => base + e).find((p) => fs.existsSync(p) && fs.statSync(p).isFile());
const MAP = [
  [/^@fullcalendar\/preact(\/.*)?$/, (m) => `${FC}/preact/src${m[1] || '/index'}`],
  [/^@fullcalendar\/core(\/.*)?$/, (m) => `${FC}/core-types/src${m[1] || '/index'}`],
  [/^@full-ui\/headless-calendar(\/.*)?$/, (m) => `${FC}/headless-calendar/src${m[1] || '/index'}`],
  [/^react\/jsx-runtime$/, () => `${SRC}/preact/jsx-runtime/src/index`],
  [/^react(-dom)?$/, () => `${SRC}/preact/compat/src/index`],
  [/^react-dom\/client$/, () => `${SRC}/preact/compat/client`],
  [/^preact$/, () => `${SRC}/preact/src/index`],
  [/^preact\/hooks$/, () => `${SRC}/preact/hooks/src/index`],
  [/^preact\/compat$/, () => `${SRC}/preact/compat/src/index`],
  [/^preact\/compat\/client$/, () => `${SRC}/preact/compat/client`],
  [/^preact\/jsx-runtime$/, () => `${SRC}/preact/jsx-runtime/src/index`],
  [/^temporal-polyfill\/fns\/(.*)$/, (m) => `${SRC}/temporal-polyfill/polyfill/src/funcApi/${m[1][0].toLowerCase()}${m[1].slice(1)}`],
  [/^temporal-utils(\/.*)?$/, (m) => `${SRC}/temporal-polyfill/utils/src${m[1] || '/index'}`],
  [/^temporal-spec(\/.*)?$/, (m) => `${SRC}/temporal-polyfill/spec/src${m[1] || '/index'}`],
];
const resolver = {
  name: 'fullcalendar-sources',
  setup(b) {
    b.onResolve({ filter: /^[@a-z]/ }, (a) => {
      for (const [re, to] of MAP) {
        const m = a.path.match(re);
        if (!m) continue;
        const p = find(to(m));
        return p ? { path: p } : { errors: [{ text: `cannot resolve ${a.path}` }] };
      }
    });
  },
};

const entry = path.join(SRC, 'entry.ts');
fs.writeFileSync(entry, [
  `export { Calendar } from '${FC}/vanilla/src/Calendar'`,
  `export { default as dayGridPlugin } from '@fullcalendar/preact/daygrid'`,
  `export { default as timeGridPlugin } from '@fullcalendar/preact/timegrid'`,
  `export { default as interactionPlugin } from '@fullcalendar/preact/interaction'`,
  `export { default as breezyTheme } from '@fullcalendar/preact/themes/breezy'`,
].join('\n'));

fs.mkdirSync(OUT, { recursive: true });
await build({
  entryPoints: [entry], bundle: true, format: 'esm', outfile: `${OUT}/fullcalendar.js`, minifyWhitespace: true, minifySyntax: true, // identifiers kept: CSS-module class names stay prefixed and can't clash with the app
  target: 'es2020',
  plugins: [resolver], jsx: 'automatic', jsxImportSource: 'preact', loader: { '.module.css': 'local-css' },
  // FullCalendar relies on class fields not shadowing prototype values
  tsconfigRaw: { compilerOptions: { useDefineForClassFields: false } }, logLevel: 'error', legalComments: 'none',
});
const css = fs.readFileSync(`${OUT}/fullcalendar.css`, 'utf8') + '\n' + fs.readFileSync(`${FC}/preact/src/themes/breezy/theme.css`, 'utf8');
fs.writeFileSync(`${OUT}/fullcalendar.css`, css);
fs.writeFileSync(`${OUT}/LICENSES.md`, [
  '# Third-party licenses', '',
  'Built by scripts/build-fullcalendar.mjs from these sources, all MIT licensed:', '',
  ...REPOS.map(([d, u, s]) => `- ${d}: ${u} at ${s}`), '',
  ...REPOS.map(([d]) => {
    const lic = ['LICENSE.md', 'LICENSE', 'polyfill/LICENSE'].map((f) => path.join(SRC, d, f)).find((f) => fs.existsSync(f));
    return `## ${d}\n\n${fs.readFileSync(lic, 'utf8').trim()}\n`;
  }),
].join('\n'));
console.log('fullcalendar', fs.statSync(`${OUT}/fullcalendar.js`).size, 'bytes');
