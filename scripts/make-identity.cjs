// Draws the icons for both pages and the link-preview card, into public/.
// Run after changing the look: node scripts/make-identity.cjs (needs Playwright and Chromium).
const { chromium } = require('playwright');
const { readFileSync, mkdirSync } = require('fs');
const path = require('path');

const pub = path.join(__dirname, '..', 'public');
const FONTS = "@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@500;600&family=Instrument+Serif&family=Italianno&display=swap');";
const C = { cream: '#f5ece6', blush: '#ebd8d9', wine: '#612b40', ink: '#292321', muted: '#6b5a5e' };

// The mark: "NV" in the site's serif (the script name is too thin to read at tab size).
// Wine on cream for the booking page, cream on wine for Rose's admin, so the two never get mixed up.
const icon = (size, admin, maskable = false) => `<!DOCTYPE html><style>${FONTS}
*{margin:0}html,body{width:${size}px;height:${size}px;background:${admin ? C.wine : C.cream}}
div{width:100%;height:100%;display:grid;place-items:center;font:400 ${size * (maskable ? 0.4 : size <= 32 ? 0.66 : 0.52)}px/1 'Instrument Serif',serif;
letter-spacing:.01em;color:${admin ? C.cream : C.wine};padding-top:${size * 0.04}px;box-sizing:border-box}
</style><div>NV</div>`;

const photo = 'data:image/webp;base64,' + readFileSync(path.join(pub, 'img/red-hearts-1080.webp')).toString('base64');
const card = `<!DOCTYPE html><style>${FONTS}
*{margin:0;box-sizing:border-box}html,body{width:1200px;height:630px;background:${C.cream};font-family:'DM Sans',sans-serif;color:${C.ink}}
.c{display:grid;grid-template-columns:520px 1fr;height:100%}
.p{background:url(${photo}) center/cover}
.t{display:flex;flex-direction:column;justify-content:center;padding:0 72px}
h1{font:400 128px/1 'Italianno',cursive;color:${C.wine};margin-left:-6px}
p{font:400 44px/1.15 'Instrument Serif',serif;margin-top:18px}
small{display:block;font-size:24px;font-weight:500;color:${C.muted};margin-top:40px;letter-spacing:.01em}
</style><div class="c"><div class="p"></div><div class="t"><h1>Nails Voyage</h1><p>Mobile nail technician in Accra</p><small>Book online</small></div></div>`;

(async () => {
  const b = await chromium.launch();
  const shot = async (html, w, h, file) => {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(pub, file), type: file.endsWith('.jpg') ? 'jpeg' : 'png', quality: file.endsWith('.jpg') ? 86 : undefined });
    await p.close();
  };
  mkdirSync(path.join(pub, 'admin'), { recursive: true });
  for (const [dir, admin] of [['', false], ['admin/', true]]) {
    await shot(icon(32, admin), 32, 32, `${dir}favicon-32.png`);
    await shot(icon(180, admin), 180, 180, `${dir}apple-touch-icon.png`);
    await shot(icon(192, admin), 192, 192, `${dir}icon-192.png`);
    await shot(icon(512, admin, 1), 512, 512, `${dir}icon-512.png`); // maskable: kept inside the safe circle
  }
  await shot(card, 1200, 630, 'og.jpg');
  await b.close();
})();
