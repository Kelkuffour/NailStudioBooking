// QR encoder by Kazuhiko Arase (MIT), vendored in ./qr. Returns an SVG path.
// @ts-ignore
import QRCode from './qr/index.js';
// @ts-ignore
import ECL from './qr/QRErrorCorrectLevel.js';

export function qrPath(text: string) {
  const q = new QRCode(-1, ECL.M);
  q.addData(text);
  q.make();
  const n: number = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return { d, n };
}
