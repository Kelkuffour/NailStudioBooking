// Builds once, then serves dist/ on $PORT. Figma restarts it when src/ changes.
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { readFileSync } from 'node:fs';
execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
const port = Number(process.env.PORT || 5173);
const host = process.env.FIGMA_DEV_SERVER_HOST || '0.0.0.0';
http
  .createServer((req, res) => {
    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.end(readFileSync('dist/index.html'));
  })
  .listen(port, host, () => console.log(`Slotted on http://${host}:${port}`));
