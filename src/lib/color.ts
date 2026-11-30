// Text colour that stays readable on the owner's brand colour.
export function brandVars(hex: string): any {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Pick whichever of white or ink gives more contrast.
  const onWhite = 1.05 / (L + 0.05);
  const onInk = (L + 0.05) / 0.0178;
  return { '--brand': hex, '--on-brand': onInk > onWhite ? '#16203a' : '#ffffff' };
}
