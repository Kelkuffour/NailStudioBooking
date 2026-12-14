// Builds once, then serves dist/ on $PORT: the booking site at / and Rose's admin at /admin/.
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'inherit' });
const types = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.avif': 'image/avif', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png' };
const port = Number(process.env.PORT || 5173);
const host = process.env.FIGMA_DEV_SERVER_HOST || '0.0.0.0';
http
  .createServer((req, res) => {
    let file = join('dist', normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''));
    try {
      if (statSync(file).isDirectory()) file = join(file, 'index.html');
      res.setHeader('content-type', types[extname(file)] || 'application/octet-stream');
      res.end(readFileSync(file));
    } catch {
      res.statusCode = 404;
      res.end('Not found');
    }
  })
  .listen(port, host, () => console.log(`Nails Voyage on http://${host}:${port} (admin at /admin/)`));
