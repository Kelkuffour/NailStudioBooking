// Inlines a client's logo file into src/logos.ts, unchanged, as a data: URI.
// Usage: node scripts/logo-to-ts.mjs haizel-luxe-studio ~/Downloads/haizel-logo.png
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [slug, file] = process.argv.slice(2);
if (!slug || !file) {
  console.error('Usage: node scripts/logo-to-ts.mjs <slug> <logo file>');
  process.exit(1);
}
const types = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const type = types[path.extname(file).toLowerCase()];
if (!type) {
  console.error('Logo must be PNG, JPG, SVG or WebP.');
  process.exit(1);
}
const uri = `data:${type};base64,${readFileSync(file).toString('base64')}`;
const target = 'src/logos.ts';
const src = readFileSync(target, 'utf8');
const line = `LOGOS[${JSON.stringify(slug)}] = ${JSON.stringify(uri)};\n`;
const kept = src.split('\n').filter((l) => !l.startsWith(`LOGOS[${JSON.stringify(slug)}]`)).join('\n');
writeFileSync(target, kept.replace(/\n*$/, '\n') + line);
console.log(`Added ${slug} logo (${(uri.length / 1024).toFixed(0)} KB) to ${target}`);
