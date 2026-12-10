// Operator tool for business configuration. There is no admin dashboard:
// each business is a file in tenants/<slug>.json, reviewed in git and applied
// to the database in one transaction.
//
//   npm run tenant:check <slug>           validate the file (no database needed)
//   npm run tenant:apply <slug>           validate, then upsert it (needs DATABASE_URL)
//
// DATABASE_URL is the Postgres connection string from Supabase
// (Project settings → Database). It is read from the environment, never from a file in the repo.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const [cmd, slug] = process.argv.slice(2);
if (!['check', 'apply'].includes(cmd) || !slug) {
  console.error('Usage: node scripts/tenant.mjs check|apply <slug>');
  process.exit(2);
}

export function validate(t) {
  const errors = [];
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  need(/^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(t.slug ?? '') && !t.slug.includes('--'), 'slug: lowercase letters, digits and single hyphens, 3–40 characters');
  need(typeof t.name === 'string' && t.name.length >= 2 && t.name.length <= 60, 'name: 2–60 characters');
  need(t.whatsapp == null || /^\+?[0-9 ]{9,18}$/.test(t.whatsapp), 'whatsapp: digits only, with country code');
  need(typeof t.deposit === 'number' && t.deposit >= 0, 'deposit: a number, 0 or more');
  need(Array.isArray(t.services) && t.services.length > 0, 'services: at least one');
  const keys = new Set();
  for (const s of t.services ?? []) {
    need(s.key && !keys.has(s.key), `services: missing or repeated key "${s.key}"`); keys.add(s.key);
    need(Number.isInteger(s.minutes) && s.minutes >= 5 && s.minutes <= 600, `services.${s.key}: minutes 5–600`);
    need(typeof s.price === 'number' && s.price >= 0, `services.${s.key}: price`);
    need((s.description ?? '').length <= 160, `services.${s.key}: description over 160 characters`);
  }
  const opts = new Set();
  for (const g of t.optionGroups ?? []) {
    need(['one', 'many'].includes(g.pick), `optionGroups.${g.key}: pick must be "one" or "many"`);
    const seen = new Set();
    for (const o of g.options ?? []) {
      need(o.key && !seen.has(o.key), `optionGroups.${g.key}: missing or repeated option key "${o.key}"`); seen.add(o.key);
      opts.add(`${g.key}/${o.key}`);
    }
    if (g.pick === 'one') need((g.options ?? []).filter((o) => o.default).length <= 1, `optionGroups.${g.key}: more than one default`);
  }
  for (const h of t.hours ?? []) {
    need(Number.isInteger(h.weekday) && h.weekday >= 0 && h.weekday <= 6, 'hours: weekday 0 (Sunday) to 6 (Saturday)');
    need(hhmm.test(h.opens) && hhmm.test(h.closes) && h.opens < h.closes, `hours: ${h.opens}–${h.closes} on day ${h.weekday}`);
  }
  for (const v of t.rules?.slotTimes ?? []) need(hhmm.test(v), `rules.slotTimes: "${v}" is not HH:MM`);
  for (const i of t.gallery ?? []) {
    need(!i.service || keys.has(i.service), `gallery "${i.title}": unknown service "${i.service}"`);
    for (const o of i.options ?? []) need(opts.has(o), `gallery "${i.title}": unknown option "${o}"`);
  }
  for (const b of t.blocked ?? []) need(!Number.isNaN(Date.parse(b.from)) && !Number.isNaN(Date.parse(b.to)) && b.from < b.to, `blocked: ${b.from} → ${b.to}`);
  return errors;
}

const file = `${root}tenants/${slug}.json`;
const tenant = JSON.parse(readFileSync(file, 'utf8'));
const errors = validate(tenant);
if (tenant.slug !== slug) errors.push(`the file is named ${slug} but its slug is ${tenant.slug}`);
if (errors.length) {
  console.error(`✗ ${file}\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
const options = (tenant.optionGroups ?? []).reduce((n, g) => n + (g.options ?? []).length, 0);
console.log(`✓ ${tenant.name}: ${tenant.services.length} services, ${options} options, ${(tenant.hours ?? []).length} opening intervals, ${(tenant.gallery ?? []).length} photos, ${tenant.live ? 'live' : 'not live'}`);
for (const todo of tenant.TODO ?? []) console.log(`  · still to do: ${todo}`);
if (cmd === 'check') process.exit(0);

if (!process.env.DATABASE_URL) {
  console.error('Set DATABASE_URL to the Supabase Postgres connection string.');
  process.exit(2);
}
// The JSON goes in through a psql variable, so it is quoted by psql, not by us.
const run = spawnSync('psql', [process.env.DATABASE_URL, '-v', 'ON_ERROR_STOP=1', '-At', '-v', `tenant=${JSON.stringify(tenant)}`],
  { input: "select apply_tenant(:'tenant'::jsonb);\n", encoding: 'utf8' });
if (run.status !== 0) {
  console.error(run.stderr || run.error?.message);
  process.exit(1);
}
console.log(`✓ applied (business id ${run.stdout.trim()})`);
